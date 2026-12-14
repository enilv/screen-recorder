import { CanvasCompositor, type Compositor, type CompositorOptions } from './compositor.ts';
import { buildDisplayVideoConstraints, isSafariUserAgent, QUALITY_PRESETS, type RecordingQuality } from './constraints.ts';
import { errorName, ScreenRecorderError, type ScreenRecorderErrorCode } from './errors.ts';
import { DEFAULT_MIME_TYPES, extensionFor, isVideoContainer, pickMimeType } from './mime.ts';

export type RecorderState = 'idle' | 'preparing' | 'ready' | 'recording' | 'paused' | 'stopping';

export interface RecordingResult {
    blob: Blob;
    /** The container the browser actually produced, which can differ from the one requested. */
    mimeType: string;
    extension: 'mp4' | 'webm';
    /** True when recording was interrupted and this holds only what was captured until then. */
    partial: boolean;
    /** Recorded time, excluding pauses. */
    durationMs: number;
}

export interface RecorderSnapshot {
    state: RecorderState;
    error: ScreenRecorderError | null;
    /** Stream to show as a live preview (screen, overlays and mixed audio). */
    previewStream: MediaStream | null;
    micEnabled: boolean;
    webcamStream: MediaStream | null;
    result: RecordingResult | null;
}

export interface PrepareOptions {
    /** Capture resolution and default bitrate. Default 'high'. */
    quality?: RecordingQuality;
    /** Overrides the bitrate from the quality preset. */
    videoBitsPerSecond?: number;
    /** Capture frame rate. Default 60. */
    frameRate?: number;
    /** Ask the browser to include tab or system audio. Default true. */
    systemAudio?: boolean;
    /** true for the default microphone, or a deviceId from enumerateDevices(). */
    microphone?: boolean | string;
}

export interface RecorderEnvironment {
    mediaDevices: MediaDevices | undefined;
    MediaRecorder: typeof MediaRecorder;
    MediaStream: typeof MediaStream;
    AudioContext: typeof AudioContext | undefined;
    userAgent: string;
    createCompositor: (options: CompositorOptions) => Compositor;
    now: () => number;
}

export interface ScreenRecorderOptions {
    /**
     * Canvas compositing (webcam overlay, watermark). Set false to record the raw
     * screen track: lower CPU use, but no webcam overlay or watermark.
     */
    compositor?: CompositorOptions | false;
    /** Containers to try, in order. */
    mimeTypes?: readonly string[];
    /** Milliseconds between dataavailable events. Default 1000. */
    timeslice?: number;
    /**
     * Replaces the default getDisplayMedia video constraints. Receives the requested
     * quality and frame rate and whether the browser looks like Safari.
     */
    displayConstraints?: (context: { quality: RecordingQuality; frameRate: number; safari: boolean }) => MediaTrackConstraints;
    /** Replace browser APIs, for tests or unusual runtimes. */
    environment?: Partial<RecorderEnvironment>;
}

const AUDIO_PROCESSING = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

function browserEnvironment(): RecorderEnvironment {
    const w = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    return {
        mediaDevices: globalThis.navigator?.mediaDevices,
        MediaRecorder: globalThis.MediaRecorder,
        MediaStream: globalThis.MediaStream,
        AudioContext: w.AudioContext ?? w.webkitAudioContext,
        userAgent: globalThis.navigator?.userAgent ?? '',
        createCompositor: options => new CanvasCompositor(options),
        now: () => Date.now(),
    };
}

// A context created after an await may start suspended (autoplay policy), which records silence.
function resumeAudio(ctx: AudioContext): void {
    if (ctx.state === 'suspended') ctx.resume().catch(() => { });
}

function stopTracks(stream: MediaStream | null | undefined): void {
    stream?.getTracks().forEach(track => track.stop());
}

/**
 * Two-phase screen recorder: prepare() asks for the screen and builds a preview,
 * start() begins recording (so an app can show a countdown in between).
 *
 * Framework-agnostic. Observe it with subscribe()/getSnapshot(), which also
 * makes it work with React's useSyncExternalStore.
 */
export class ScreenRecorder {
    private readonly options: ScreenRecorderOptions;
    private env: RecorderEnvironment | null = null;
    private snapshot: RecorderSnapshot = {
        state: 'idle', error: null, previewStream: null, micEnabled: false, webcamStream: null, result: null,
    };
    private readonly listeners = new Set<() => void>();

    // A newer request makes every pending permission prompt or preview step stale.
    private revision = 0;
    private micRequest = 0;
    private cameraRequest = 0;
    private basicRetry = false;

    private displayStream: MediaStream | null = null;
    private composedStream: MediaStream | null = null;
    private micStream: MediaStream | null = null;
    private webcamStream: MediaStream | null = null;
    private audioContext: AudioContext | null = null;
    private audioDestination: MediaStreamAudioDestinationNode | null = null;
    private compositor: Compositor | null = null;
    private recorder: MediaRecorder | null = null;
    private started = false;
    private chunks: Blob[] = [];
    private stopWaiters: Array<(result: RecordingResult | null) => void> = [];
    private startedAt = 0;
    private pausedAt = 0;
    private pausedTotal = 0;

    constructor(options: ScreenRecorderOptions = {}) {
        // Browser APIs are read lazily so the recorder can be constructed during SSR.
        this.options = options;
    }

    /** Subscribe to snapshot changes. Returns an unsubscribe function. */
    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };

    /** Current immutable state. A new object is created on every change. */
    getSnapshot = (): RecorderSnapshot => this.snapshot;

    /** Clears the last error without changing anything else. */
    clearError(): void {
        if (this.snapshot.error) this.update({ error: null });
    }

    /**
     * Asks the user to pick a screen and builds the preview. Resolves true when ready
     * for start(), false when a newer call or reset() superseded it, and rejects with
     * a ScreenRecorderError when capture fails.
     */
    async prepare(options: PrepareOptions = {}): Promise<boolean> {
        const state = this.snapshot.state;
        if (state === 'recording' || state === 'paused' || state === 'stopping') {
            // Reject without touching the snapshot: the running recording is fine.
            throw new ScreenRecorderError('busy');
        }
        if (this.recorder || this.displayStream) this.releaseCapture(false);

        const env = this.environment();
        const revision = ++this.revision;
        const isCurrent = () => revision === this.revision;
        let endedError: ScreenRecorderError | null = null;
        const superseded = () => {
            if (endedError) throw endedError;
            return false;
        };

        this.chunks = [];
        this.update({ state: 'preparing', error: null, result: null, previewStream: null, micEnabled: false });

        const mediaDevices = env.mediaDevices;
        if (!mediaDevices?.getDisplayMedia || !env.MediaRecorder) throw this.abort('unsupported');

        const quality = options.quality ?? 'high';
        const frameRate = options.frameRate ?? 60;
        const bitrate = options.videoBitsPerSecond ?? QUALITY_PRESETS[quality].videoBitsPerSecond;

        // Never reopen the picker automatically: each prompt needs an explicit user action.
        const basic = this.basicRetry;
        let display: MediaStream;
        try {
            display = await mediaDevices.getDisplayMedia({
                video: basic ? true : (this.options.displayConstraints ?? buildDisplayVideoConstraints)({
                    quality, frameRate, safari: isSafariUserAgent(env.userAgent),
                }),
                audio: options.systemAudio ?? true,
            });
        } catch (error) {
            if (!isCurrent()) return false;
            const name = errorName(error);
            if (name === 'NotAllowedError') throw this.abort('cancelled', error);
            if (!basic && (name === 'OverconstrainedError' || name === 'TypeError')) {
                this.basicRetry = true;
                throw this.abort('overconstrained', error);
            }
            throw this.abort('capture-failed', error);
        }
        if (!isCurrent()) {
            stopTracks(display);
            return false;
        }
        this.basicRetry = false;
        this.displayStream = display;

        const videoTrack = display.getVideoTracks()[0];
        if (videoTrack?.readyState !== 'live') throw this.abort('ended');

        // Sharing can end while a later permission prompt or the preview is pending.
        let endPreparation: () => void = () => { };
        const preparationEnded = new Promise<null>(resolve => { endPreparation = () => resolve(null); });
        videoTrack.onended = () => {
            if (!isCurrent() || this.displayStream !== display) return;
            endedError = this.abort('ended');
            endPreparation();
        };

        try {
            // 1. Compose the frame (webcam overlay, watermark) or use the raw track.
            let composed: MediaStream;
            if (this.options.compositor === false) {
                composed = new env.MediaStream(display.getVideoTracks());
            } else {
                this.compositor ??= env.createCompositor(this.options.compositor ?? {});
                this.compositor.setWebcamStream(this.webcamStream);
                composed = await this.compositor.start(display);
                if (!isCurrent()) {
                    stopTracks(composed);
                    return superseded();
                }
            }
            display.getAudioTracks().forEach(track => composed.addTrack(track));
            this.composedStream = composed;

            // 2. Microphone. A denied microphone does not stop the screen recording.
            let mic: MediaStream | null = null;
            if (options.microphone) {
                const deviceId = typeof options.microphone === 'string' ? { deviceId: { exact: options.microphone } } : {};
                try {
                    const request = mediaDevices.getUserMedia({ audio: { ...deviceId, ...AUDIO_PROCESSING } }).then(stream => {
                        if (isCurrent()) return stream;
                        stopTracks(stream);
                        return null;
                    });
                    mic = await Promise.race([request, preparationEnded]);
                    if (!mic || !isCurrent()) {
                        stopTracks(mic);
                        return superseded();
                    }
                    this.micStream = mic;
                    this.update({ micEnabled: mic.getAudioTracks().some(t => t.readyState === 'live' && t.enabled) });
                } catch (error) {
                    if (!isCurrent()) return superseded();
                    mic = null;
                    this.update({ error: new ScreenRecorderError('microphone-failed', error) });
                }
            }

            // 3. Mix system audio and microphone into one track. The mix exists even with no
            // source yet, so a microphone turned on during recording is still recorded.
            let finalStream = composed;
            const hasSystemAudio = composed.getAudioTracks().length > 0;
            if (env.AudioContext) {
                const ctx = new env.AudioContext();
                const destination = ctx.createMediaStreamDestination();
                this.audioContext = ctx;
                this.audioDestination = destination;
                resumeAudio(ctx);
                if (hasSystemAudio) ctx.createMediaStreamSource(composed).connect(ctx.createGain()).connect(destination);
                if (mic && mic.getAudioTracks().length > 0) ctx.createMediaStreamSource(mic).connect(ctx.createGain()).connect(destination);
                const mixed = destination.stream.getAudioTracks()[0];
                if (mixed) finalStream = new env.MediaStream([...composed.getVideoTracks(), mixed]);
            }

            if (videoTrack.readyState !== 'live') throw this.abort('ended');

            // 4. Create the recorder, but do not start it yet.
            const mimeType = pickMimeType(t => env.MediaRecorder.isTypeSupported(t), this.options.mimeTypes ?? DEFAULT_MIME_TYPES);
            const recorder = new env.MediaRecorder(finalStream, {
                ...(mimeType ? { mimeType } : {}),
                videoBitsPerSecond: bitrate,
            });
            this.recorder = recorder;
            this.attachRecorderHandlers(recorder, mimeType, display);

            this.update({ state: 'ready', previewStream: finalStream });
            return true;
        } catch (error) {
            if (error instanceof ScreenRecorderError) throw error;
            if (!isCurrent()) return superseded();
            throw this.abort('capture-failed', error);
        }
    }

    /** Starts a prepared recording. Returns false if it could not start (see snapshot.error). */
    start(): boolean {
        const recorder = this.recorder;
        if (!recorder || recorder.state !== 'inactive' || this.started) return false;
        const video = this.displayStream?.getVideoTracks()[0];
        // Sharing can end between the preview and the end of a countdown.
        if (video?.readyState !== 'live') {
            this.abort('ended');
            return false;
        }
        try {
            recorder.start(this.options.timeslice ?? 1000);
        } catch (error) {
            this.abort(video.readyState === 'live' ? 'capture-failed' : 'ended', error);
            return false;
        }
        this.started = true;
        this.startedAt = this.environment().now();
        this.pausedTotal = 0;
        this.pausedAt = 0;
        this.update({ state: 'recording' });
        return true;
    }

    pause(): void {
        if (this.recorder?.state !== 'recording') return;
        this.recorder.pause();
        this.pausedAt = this.environment().now();
        this.update({ state: 'paused' });
    }

    resume(): void {
        if (this.recorder?.state !== 'paused') return;
        this.recorder.resume();
        this.pausedTotal += this.environment().now() - this.pausedAt;
        this.pausedAt = 0;
        this.update({ state: 'recording' });
    }

    /**
     * Stops recording and resolves with the result (also stored in the snapshot),
     * or null when there is nothing to save. Calling it again while the browser is
     * finalizing waits for the same result. Before start(), it cancels the preview.
     */
    stop(): Promise<RecordingResult | null> {
        const recorder = this.recorder;
        if (recorder && recorder.state !== 'inactive') {
            const result = new Promise<RecordingResult | null>(resolve => this.stopWaiters.push(resolve));
            if (recorder.state === 'paused') this.pausedTotal += this.environment().now() - this.pausedAt;
            // Set first: some engines deliver onstop synchronously inside stop().
            this.update({ state: 'stopping' });
            try {
                recorder.stop();
            } catch (error) {
                // The browser refused to finalize. End the capture rather than offer an incomplete file.
                this.abort('interrupted-empty', error);
                this.settleStop(null);
            }
            return result;
        }
        if (recorder && this.started) {
            // stop() already queued onstop; its final chunk must not be discarded.
            return new Promise(resolve => this.stopWaiters.push(resolve));
        }
        this.releaseCapture();
        this.chunks = [];
        return Promise.resolve(null);
    }

    /** Turns the microphone on or off. Can be called before or during recording. */
    async setMicrophoneEnabled(enabled: boolean): Promise<void> {
        const request = ++this.micRequest;
        const current = this.micStream;
        if (!enabled) {
            current?.getAudioTracks().forEach(track => { track.enabled = false; });
            this.update({ micEnabled: false });
            return;
        }
        if (current?.active && current.getAudioTracks().length > 0) {
            current.getAudioTracks().forEach(track => { track.enabled = true; });
            this.update({ micEnabled: true });
            return;
        }
        try {
            const stream = await this.environment().mediaDevices!.getUserMedia({ audio: AUDIO_PROCESSING });
            if (request !== this.micRequest) {
                stopTracks(stream);
                return;
            }
            stopTracks(this.micStream);
            this.micStream = stream;
            // Inject into the running mix. Without one (before prepare()), it joins the next mix.
            if (this.audioContext && this.audioDestination) {
                resumeAudio(this.audioContext);
                this.audioContext.createMediaStreamSource(stream).connect(this.audioContext.createGain()).connect(this.audioDestination);
            }
            this.update({ micEnabled: true });
        } catch (error) {
            if (request !== this.micRequest) return;
            this.update({ micEnabled: false, error: new ScreenRecorderError('microphone-failed', error) });
        }
    }

    /** Turns the webcam overlay on or off. Can be called before or during recording. */
    async setWebcamEnabled(enabled: boolean): Promise<void> {
        const request = ++this.cameraRequest;
        if (!enabled) {
            stopTracks(this.webcamStream);
            this.webcamStream = null;
            this.compositor?.setWebcamStream(null);
            this.update({ webcamStream: null });
            return;
        }
        if (this.webcamStream?.active) return;
        try {
            const stream = await this.environment().mediaDevices!.getUserMedia({ video: true });
            if (request !== this.cameraRequest) {
                stopTracks(stream);
                return;
            }
            this.webcamStream = stream;
            this.compositor?.setWebcamStream(stream);
            this.update({ webcamStream: stream });
        } catch (error) {
            if (request !== this.cameraRequest) return;
            this.update({ webcamStream: null, error: new ScreenRecorderError('camera-failed', error) });
        }
    }

    /** Stops everything and clears the result and error. */
    reset(): void {
        const recorder = this.recorder;
        this.releaseCapture(false);
        this.chunks = [];
        if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch { /* Its sources are already stopped. */ }
        }
        this.settleStop(null);
        this.update({
            state: 'idle', error: null, result: null, previewStream: null, micEnabled: false, webcamStream: null,
        });
    }

    private attachRecorderHandlers(recorder: MediaRecorder, requestedType: string, display: MediaStream): void {
        let interrupted = false;
        let mustDiscard = false;

        recorder.onerror = event => {
            if (this.recorder !== recorder) return;
            // The error arrives before the last dataavailable and stop events.
            interrupted = true;
            const cause = 'error' in event ? (event as { error?: unknown }).error : undefined;
            if (errorName(cause) === 'SecurityError') {
                // An isolation change invalidates the recording. Do not offer buffered data.
                mustDiscard = true;
                this.chunks = [];
            }
        };

        recorder.ondataavailable = event => {
            if (this.recorder !== recorder || mustDiscard) return;
            if (event.data.size > 0) this.chunks.push(event.data);
        };

        recorder.onstop = () => {
            if (this.recorder !== recorder) return;
            // Use the container the browser emitted, not only the one requested.
            const emitted = this.chunks.find(chunk => isVideoContainer(chunk.type))?.type;
            const mimeType = emitted ?? (isVideoContainer(recorder.mimeType) ? recorder.mimeType : requestedType || 'video/webm');
            const blob = new Blob(this.chunks, { type: mimeType });
            const now = this.environment().now();
            const durationMs = this.started ? Math.max(0, now - this.startedAt - this.pausedTotal) : 0;
            this.chunks = [];
            this.releaseCapture();
            if (blob.size === 0) {
                this.fail(interrupted ? 'interrupted-empty' : 'empty');
                this.settleStop(null);
                return;
            }
            const result: RecordingResult = { blob, mimeType, extension: extensionFor(mimeType), partial: interrupted, durationMs };
            this.update({ result, error: interrupted ? new ScreenRecorderError('interrupted-partial') : null });
            this.settleStop(result);
        };

        // The browser's own "Stop sharing" button.
        display.getVideoTracks()[0]!.onended = () => {
            if (this.displayStream !== display || this.recorder !== recorder) return;
            if (recorder.state === 'inactive' && !this.started) this.fail('ended');
            void this.stop();
        };
    }

    private settleStop(result: RecordingResult | null): void {
        const waiters = this.stopWaiters;
        this.stopWaiters = [];
        waiters.forEach(resolve => resolve(result));
    }

    /** Releases every device and stream. Prepared recorders are inactive, so tracks need an explicit stop. */
    private releaseCapture(notify = true): void {
        this.revision++;
        this.micRequest++;
        this.cameraRequest++;
        this.displayStream?.getVideoTracks().forEach(track => { track.onended = null; });
        this.compositor?.stop();
        const tracks = new Set<MediaStreamTrack>();
        [this.displayStream, this.composedStream, this.micStream, this.audioDestination?.stream, this.webcamStream]
            .forEach(stream => stream?.getTracks().forEach(track => tracks.add(track)));
        tracks.forEach(track => track.stop());
        if (this.audioContext && this.audioContext.state !== 'closed') this.audioContext.close().catch(() => { });
        this.audioContext = null;
        this.audioDestination = null;
        this.displayStream = null;
        this.composedStream = null;
        this.micStream = null;
        this.webcamStream = null;
        this.recorder = null;
        this.started = false;
        if (notify) {
            this.update({ state: 'idle', previewStream: null, micEnabled: false, webcamStream: null });
        }
    }

    private abort(code: ScreenRecorderErrorCode, cause?: unknown): ScreenRecorderError {
        this.releaseCapture();
        this.chunks = [];
        return this.fail(code, cause);
    }

    private fail(code: ScreenRecorderErrorCode, cause?: unknown): ScreenRecorderError {
        const error = new ScreenRecorderError(code, cause);
        this.update({ error });
        return error;
    }

    private update(patch: Partial<RecorderSnapshot>): void {
        this.snapshot = { ...this.snapshot, ...patch };
        this.listeners.forEach(listener => listener());
    }

    private environment(): RecorderEnvironment {
        this.env ??= { ...browserEnvironment(), ...this.options.environment };
        return this.env;
    }
}
