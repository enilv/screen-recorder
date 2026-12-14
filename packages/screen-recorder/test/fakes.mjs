// Minimal stand-ins for the browser media APIs the recorder touches.
export class FakeTrack {
    constructor(kind) { this.kind = kind; this.readyState = 'live'; this.enabled = true; this.onended = null; this.listeners = new Set(); }
    stop() { this.readyState = 'ended'; }
    getSettings() { return { width: 1920, height: 1080, frameRate: 60 }; }
    addEventListener(_type, fn) { this.listeners.add(fn); }
    removeEventListener(_type, fn) { this.listeners.delete(fn); }
    /** Simulates the browser's "Stop sharing" button. */
    end() { this.readyState = 'ended'; this.onended?.(); this.listeners.forEach(fn => fn()); }
}

export class FakeStream {
    constructor(tracks = []) { this.tracks = [...tracks]; }
    getTracks() { return [...this.tracks]; }
    getVideoTracks() { return this.tracks.filter(t => t.kind === 'video'); }
    getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio'); }
    addTrack(track) { this.tracks.push(track); }
    get active() { return this.tracks.some(t => t.readyState === 'live'); }
}

export function makeRecorderClass({ supported = ['video/webm;codecs=vp9', 'video/webm'], chunkType = 'video/webm', chunkData = 'frame' } = {}) {
    return class FakeMediaRecorder {
        static instances = [];
        static isTypeSupported(type) { return supported.includes(type.replace(/\s/g, '')); }
        constructor(stream, options = {}) {
            this.stream = stream;
            this.options = options;
            this.mimeType = options.mimeType ?? '';
            this.state = 'inactive';
            FakeMediaRecorder.instances.push(this);
        }
        start(timeslice) { this.timeslice = timeslice; this.state = 'recording'; }
        pause() { this.state = 'paused'; }
        resume() { this.state = 'recording'; }
        stop() {
            this.state = 'inactive';
            queueMicrotask(() => {
                if (chunkData) this.ondataavailable?.({ data: new Blob([chunkData], { type: chunkType }) });
                this.onstop?.();
            });
        }
    };
}

export class FakeAudioContext {
    static instances = [];
    static initialState = 'running';
    constructor() { this.state = FakeAudioContext.initialState; this.sources = 0; this.resumed = 0; FakeAudioContext.instances.push(this); }
    resume() { this.resumed++; this.state = 'running'; return Promise.resolve(); }
    createMediaStreamDestination() { return { stream: new FakeStream([new FakeTrack('audio')]) }; }
    createMediaStreamSource() { this.sources++; return { connect: node => node }; }
    createGain() { return { gain: { value: 1 }, connect: node => node }; }
    close() { this.state = 'closed'; return Promise.resolve(); }
}

export function makeEnvironment({ display, getDisplayMedia, getUserMedia, recorder, userAgent = 'Mozilla/5.0 Chrome/131' } = {}) {
    const calls = { display: [], user: [] };
    let clock = 0;
    const env = {
        mediaDevices: {
            getDisplayMedia: getDisplayMedia ?? (async constraints => {
                calls.display.push(constraints);
                return display ?? new FakeStream([new FakeTrack('video'), new FakeTrack('audio')]);
            }),
            getUserMedia: getUserMedia ?? (async constraints => {
                calls.user.push(constraints);
                return new FakeStream([new FakeTrack(constraints.video ? 'video' : 'audio')]);
            }),
        },
        MediaRecorder: recorder ?? makeRecorderClass(),
        MediaStream: FakeStream,
        AudioContext: FakeAudioContext,
        userAgent,
        createCompositor: () => ({
            webcam: null,
            start: async source => new FakeStream(source.getVideoTracks()),
            setWebcamStream(stream) { this.webcam = stream; },
            stop() { },
        }),
        now: () => clock,
    };
    return { env, calls, advance: ms => { clock += ms; } };
}

export function domError(name) {
    const error = new Error(name);
    error.name = name;
    return error;
}
