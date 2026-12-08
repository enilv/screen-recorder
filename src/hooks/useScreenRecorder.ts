import { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { CanvasProcessor } from '../utils/CanvasProcessor';

export type RecordingQuality = 'high' | 'medium' | 'low';

interface UseScreenRecorderReturn {
    prepareRecording: (micId?: string, quality?: RecordingQuality, bitrate?: number) => Promise<void>;
    beginRecording: () => void;
    stopRecording: () => void;
    pauseRecording: () => void;
    resumeRecording: () => void;
    resetRecording: () => void;
    isPreparing: boolean;
    isRecording: boolean;
    isPaused: boolean;
    mediaBlobUrl: string | null;
    error: string | null;
    setError: (error: string | null) => void;
    previewStream: MediaStream | null;
    fileExtension: string;
    isFaceCamEnabled: boolean;
    faceCamStream: MediaStream | null;
    toggleFaceCam: () => Promise<void>;
    isMicEnabled: boolean;
    toggleMic: () => Promise<void>;
}

export const useScreenRecorder = (): UseScreenRecorderReturn => {
    const captureText = useTranslations('Hero');
    const basicCaptureRetryRef = useRef(false);
    const [isPreparing, setIsPreparing] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [mediaBlobUrl, setMediaBlobUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
    const [fileExtension, setFileExtension] = useState<string>('webm');

    const [faceCamStream, setFaceCamStream] = useState<MediaStream | null>(null);
    const [isFaceCamEnabled, setIsFaceCamEnabled] = useState(false);
    const [isMicEnabled, setIsMicEnabled] = useState(false);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const startedRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const audioContextRef = useRef<AudioContext | null>(null);
    const audioDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
    const canvasProcessorRef = useRef<CanvasProcessor | null>(null);

    // Store streams for cleanup
    const displayStreamRef = useRef<MediaStream | null>(null);
    const processedStreamRef = useRef<MediaStream | null>(null);
    const micStreamRef = useRef<MediaStream | null>(null);
    const faceCamStreamRef = useRef<MediaStream | null>(null);
    const captureRevisionRef = useRef(0);
    const micRequestRef = useRef(0);
    const cameraRequestRef = useRef(0);

    // A prepared recorder is inactive, so its tracks need an explicit release path.
    const releaseCapture = useCallback((updateUI = true) => {
        // Permission prompts can complete long after this preview or recording has ended.
        captureRevisionRef.current++;
        micRequestRef.current++;
        cameraRequestRef.current++;
        displayStreamRef.current?.getVideoTracks().forEach(track => { track.onended = null; });
        canvasProcessorRef.current?.stopProcessing();
        const tracks = new Set<MediaStreamTrack>();
        [displayStreamRef.current, processedStreamRef.current, micStreamRef.current,
            audioDestinationRef.current?.stream, faceCamStreamRef.current].forEach(stream => {
            stream?.getTracks().forEach(track => tracks.add(track));
        });
        tracks.forEach(track => track.stop());
        if (audioContextRef.current?.state !== 'closed') {
            audioContextRef.current?.close().catch(() => { });
        }
        audioContextRef.current = null;
        audioDestinationRef.current = null;
        displayStreamRef.current = null;
        processedStreamRef.current = null;
        micStreamRef.current = null;
        faceCamStreamRef.current = null;
        mediaRecorderRef.current = null;
        startedRecorderRef.current = null;
        if (updateUI) {
            setFaceCamStream(null);
            setIsFaceCamEnabled(false);
            setIsMicEnabled(false);
            setPreviewStream(null);
            setIsRecording(false);
            setIsPaused(false);
            setIsPreparing(false);
        }
    }, []);

    useEffect(() => () => {
        const recorder = mediaRecorderRef.current;
        releaseCapture(false);
        chunksRef.current = [];
        // The old recorder no longer owns any UI or download.
        if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch { /* Its source might already have ended. */ }
        }
    }, [releaseCapture]);

    const stopRecording = useCallback(() => {
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
            try {
                recorder.stop();
            } catch {
                // The browser refused to finalize. End the capture and don't offer an incomplete file.
                releaseCapture();
                chunksRef.current = [];
                setError(captureText('capture_interrupted_empty'));
            }
        } else if (recorder && startedRecorderRef.current === recorder) {
            // stop() queues onstop; a second click must not discard its final chunks.
            return;
        } else {
            releaseCapture();
            chunksRef.current = [];
        }
    }, [releaseCapture]);

    // Toggle Mic
    const toggleMic = useCallback(async () => {
        const request = ++micRequestRef.current;
        if (isMicEnabled) {
            // Case 1: Mic works, just turn it off (Mute)
            if (micStreamRef.current) {
                micStreamRef.current.getAudioTracks().forEach(track => track.enabled = false);
            }
            setIsMicEnabled(false);
        } else {
            // Case 2: Want to turn on

            // Sub-case A: We already have a stream, just unmute
            if (micStreamRef.current && micStreamRef.current.active && micStreamRef.current.getAudioTracks().length > 0) {
                micStreamRef.current.getAudioTracks().forEach(track => track.enabled = true);
                setIsMicEnabled(true);
                return;
            }

            // Sub-case B: No stream or lost stream, need to ask permission and setup
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true
                    }
                });
                if (request !== micRequestRef.current) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }
                micStreamRef.current = stream;

                // If we are already recording/preparing, we need to inject this new stream into the AudioContext
                if (audioContextRef.current && audioDestinationRef.current) {
                    const ctx = audioContextRef.current;
                    const dest = audioDestinationRef.current;

                    const micSource = ctx.createMediaStreamSource(stream);
                    const micGain = ctx.createGain();
                    micGain.gain.value = 1.0;
                    micSource.connect(micGain).connect(dest);
                }

                setIsMicEnabled(true);
            } catch (err) {
                if (request !== micRequestRef.current) return;
                console.error("Failed to enable Mic:", err);
                setError("Could not access microphone. Please check permissions.");
                setIsMicEnabled(false);
            }
        }
    }, [isMicEnabled]);

    // Toggle Face Cam
    const toggleFaceCam = useCallback(async () => {
        const request = ++cameraRequestRef.current;
        if (isFaceCamEnabled) {
            // Turn Off
            setIsFaceCamEnabled(false);
            if (faceCamStream) {
                faceCamStream.getTracks().forEach(track => track.stop());
                faceCamStreamRef.current = null;
                setFaceCamStream(null);
                if (canvasProcessorRef.current) {
                    canvasProcessorRef.current.setWebcamStream(null);
                }
            }
        } else {
            // Turn On
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: true });
                if (request !== cameraRequestRef.current) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }
                faceCamStreamRef.current = stream;
                setFaceCamStream(stream);
                setIsFaceCamEnabled(true);
                if (canvasProcessorRef.current) {
                    canvasProcessorRef.current.setWebcamStream(stream);
                }
            } catch (err: unknown) {
                if (request !== cameraRequestRef.current) return;
                console.error("Failed to enable Face Cam:", err);
                setError("Could not access camera. Please check permissions.");
                // Ensure state is off
                setIsFaceCamEnabled(false);
            }
        }
    }, [isFaceCamEnabled, faceCamStream]);

    // Phase 1: Prepare everything but don't start recording yet
    const prepareRecording = useCallback(async (micId?: string, quality: RecordingQuality = 'high', bitrate?: number) => {
        const revision = ++captureRevisionRef.current;
        const isCurrent = () => revision === captureRevisionRef.current;
        try {
            setError(null);
            setMediaBlobUrl(null);
            setIsPreparing(true);
            // A preselected microphone is only active after an audio track is granted.
            setIsMicEnabled(false);

            chunksRef.current = [];

            if (!canvasProcessorRef.current) {
                canvasProcessorRef.current = new CanvasProcessor();
            }

            // Sync current face cam state to processor
            if (isFaceCamEnabled && faceCamStream) {
                canvasProcessorRef.current.setWebcamStream(faceCamStream);
            }

            const qualitySettings = {
                high: { width: 3840, height: 2160, bits: 8000000 }, // Reduced to 8 Mbps for stability
                medium: { width: 1920, height: 1080, bits: 5000000 },
                low: { width: 1280, height: 720, bits: 2500000 }
            };
            const settings = qualitySettings[quality];
            const finalBitrate = bitrate || settings.bits;

            const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
            console.log(`[ScreenRecorder] Browser detection: isSafari=${isSafari}`);

            // Each browser prompt needs a fresh, explicit user request. Never reopen it automatically.
            const mediaDevices = navigator.mediaDevices;
            if (!mediaDevices?.getDisplayMedia) {
                releaseCapture();
                setError(captureText('capture_unsupported'));
                return;
            }
            const basic = basicCaptureRetryRef.current;
            let displayStream: MediaStream;
            try {
                const video: MediaTrackConstraints = isSafari
                    ? { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 60 } }
                    : { displaySurface: 'monitor', width: { ideal: settings.width }, height: { ideal: settings.height }, frameRate: { ideal: 60 } };
                displayStream = await mediaDevices.getDisplayMedia({ video: basic ? true : video, audio: true });
                if (!isCurrent()) {
                    displayStream.getTracks().forEach(track => track.stop());
                    return;
                }
                basicCaptureRetryRef.current = false;
            } catch (requestError: unknown) {
                if (!isCurrent()) return;
                const name = requestError instanceof Error ? requestError.name : '';
                releaseCapture();
                if (name === 'NotAllowedError') {
                    setError(captureText('capture_cancelled'));
                } else if (!basic && (name === 'OverconstrainedError' || name === 'TypeError')) {
                    basicCaptureRetryRef.current = true;
                    setError(captureText('capture_basic_retry'));
                } else {
                    setError(captureText('capture_failed'));
                }
                return;
            }

            // Log actual stream settings for debugging
            const videoTrack = displayStream.getVideoTracks()[0];
            if (videoTrack) {
                const trackSettings = videoTrack.getSettings();
                console.log(`[ScreenRecorder] ${isSafari ? 'Safari' : 'Standard'} Stream Captured: ${trackSettings.width}x${trackSettings.height} @ ${trackSettings.frameRate}fps`);
            }

            displayStreamRef.current = displayStream;
            if (videoTrack?.readyState !== 'live') {
                releaseCapture();
                setError(captureText('capture_ended'));
                return;
            }
            // Sharing can end before a permission prompt or preview preparation returns.
            let endPreparation: () => void = () => {};
            const preparationEnded = new Promise<null>(resolve => { endPreparation = () => resolve(null); });
            videoTrack.onended = () => {
                if (!isCurrent() || displayStreamRef.current !== displayStream) return;
                releaseCapture();
                setError(captureText('capture_ended'));
                endPreparation();
            };


            // 2. Process through canvas for watermark (now async - waits for video to be ready)
            // Uses actual video dimensions to preserve aspect ratio
            const processedStream = await canvasProcessorRef.current!.startProcessing(displayStream);
            if (!isCurrent()) {
                processedStream.getTracks().forEach(track => track.stop());
                return;
            }

            // Re-apply webcam stream if it was lost during restart (though it shouldn't be)
            if (isFaceCamEnabled && faceCamStream) {
                canvasProcessorRef.current.setWebcamStream(faceCamStream);
            }

            displayStream.getAudioTracks().forEach(track => {
                processedStream.addTrack(track);
            });
            processedStreamRef.current = processedStream;

            // 3. Prepare Microphone Stream
            let micStream: MediaStream | null = null;
            if (micId && micId !== 'none') {
                try {
                    const permission = navigator.mediaDevices.getUserMedia({
                        audio: {
                            deviceId: micId ? { exact: micId } : undefined,
                            echoCancellation: true,
                            noiseSuppression: true,
                            autoGainControl: true
                        }
                    }).then(stream => {
                        if (isCurrent()) return stream;
                        stream.getTracks().forEach(track => track.stop());
                        return null;
                    });
                    micStream = await Promise.race([permission, preparationEnded]);
                    if (!micStream) return;
                    if (!isCurrent()) {
                        micStream.getTracks().forEach(track => track.stop());
                        return;
                    }
                    micStreamRef.current = micStream;
                    setIsMicEnabled(micStream.getAudioTracks().some(track => track.readyState === 'live' && track.enabled));
                } catch (e) {
                    if (!isCurrent()) return;
                    console.warn("Mic permission denied or failed:", e);
                }
            }

            // 4. Mix Audio
            let finalStream = processedStream;
            if (micStream || processedStream.getAudioTracks().length > 0) {
                const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
                audioContextRef.current = audioCtx;
                const destination = audioCtx.createMediaStreamDestination();
                audioDestinationRef.current = destination;

                if (processedStream.getAudioTracks().length > 0) {
                    const sysSource = audioCtx.createMediaStreamSource(processedStream);
                    const sysGain = audioCtx.createGain();
                    sysGain.gain.value = 1.0;
                    sysSource.connect(sysGain).connect(destination);
                }

                if (micStream && micStream.getAudioTracks().length > 0) {
                    const micSource = audioCtx.createMediaStreamSource(micStream);
                    const micGain = audioCtx.createGain();
                    micGain.gain.value = 1.0;
                    micSource.connect(micGain).connect(destination);
                }

                const mixedAudioTrack = destination.stream.getAudioTracks()[0];
                if (mixedAudioTrack) {
                    finalStream = new MediaStream([
                        ...processedStream.getVideoTracks(),
                        mixedAudioTrack
                    ]);
                }
            }

            // 5. Show preview (but don't record yet!)
            if (displayStream.getVideoTracks()[0]?.readyState !== 'live') {
                releaseCapture();
                setError(captureText('capture_ended'));
                return;
            }
            setPreviewStream(finalStream);

            // 6. Create MediaRecorder (but don't start!)
            let mimeType = 'video/webm';
            // Prioritize MP4 as requested by user for Chrome verification
            if (MediaRecorder.isTypeSupported('video/mp4')) {
                mimeType = 'video/mp4';
            } else if (MediaRecorder.isTypeSupported('video/webm; codecs=vp9')) {
                mimeType = 'video/webm; codecs=vp9';
            } else if (MediaRecorder.isTypeSupported('video/webm; codecs=vp8')) {
                mimeType = 'video/webm; codecs=vp8';
            }

            console.log(`[ScreenRecorder] Initializing MediaRecorder with mimeType: ${mimeType} and bitrate: ${finalBitrate}`);

            const mediaRecorder = new MediaRecorder(finalStream, {
                mimeType,
                videoBitsPerSecond: finalBitrate
            });
            mediaRecorderRef.current = mediaRecorder;
            let interrupted = false;
            let mustDiscard = false;

            mediaRecorder.onerror = (event) => {
                if (mediaRecorderRef.current !== mediaRecorder) return;
                // The recorder reports the error before its last dataavailable and stop.
                interrupted = true;
                const cause = 'error' in event ? event.error : undefined;
                if (cause instanceof DOMException && cause.name === 'SecurityError') {
                    // An isolation change invalidates the recording. Do not offer the buffered data.
                    mustDiscard = true;
                    chunksRef.current = [];
                }
            };

            mediaRecorder.ondataavailable = (event) => {
                if (mediaRecorderRef.current !== mediaRecorder || mustDiscard) return;
                if (event.data.size > 0) {
                    console.log(`[ScreenRecorder] chunk available: ${event.data.size} bytes`);
                    chunksRef.current.push(event.data);
                } else {
                    console.warn("[ScreenRecorder] empty chunk received");
                }
            };

            mediaRecorder.onstop = () => {
                if (mediaRecorderRef.current !== mediaRecorder) return;
                // Use the container the browser emitted, not just the type requested at setup.
                const isVideoContainer = (type: string) => /^video\/(mp4|webm)(?:\s*;|$)/i.test(type);
                const recordedType = chunksRef.current.find(chunk => isVideoContainer(chunk.type))?.type;
                const outputType = recordedType ??
                    (isVideoContainer(mediaRecorder.mimeType) ? mediaRecorder.mimeType : mimeType);
                const blob = new Blob(chunksRef.current, { type: outputType });
                chunksRef.current = [];
                if (blob.size === 0) {
                    releaseCapture();
                    setError(captureText(interrupted ? 'capture_interrupted_empty' : 'capture_empty'));
                    return;
                }

                const ext = /^video\/mp4(?:\s*;|$)/i.test(outputType) ? 'mp4' : 'webm';
                setFileExtension(ext);
                const url = URL.createObjectURL(blob);
                setMediaBlobUrl(url);
                if (interrupted) setError(captureText('capture_interrupted_partial'));

                releaseCapture();
            };

            // Handle browser "Stop sharing" button
            videoTrack.onended = () => {
                // A queued browser event belongs only to the capture that registered it.
                if (displayStreamRef.current !== displayStream || mediaRecorderRef.current !== mediaRecorder) return;
                if (mediaRecorder.state === 'inactive' && startedRecorderRef.current !== mediaRecorder) {
                    setError(captureText('capture_ended'));
                }
                stopRecording();
            };

            setIsPreparing(false);
            // Now ready for countdown, then beginRecording()

        } catch (err: unknown) {
            if (!isCurrent()) return;
            console.error("Error preparing recording:", err);
            releaseCapture();
            setError(captureText('capture_failed'));
        }
    }, [captureText, isFaceCamEnabled, faceCamStream, releaseCapture, stopRecording]);

    // Phase 2: Actually start recording
    const beginRecording = useCallback(() => {
        const recorder = mediaRecorderRef.current;
        if (!recorder || recorder.state !== 'inactive' || startedRecorderRef.current === recorder) return;

        const sharedVideo = displayStreamRef.current?.getVideoTracks()[0];
        const abandonPreview = (reason: 'capture_ended' | 'capture_failed') => {
            releaseCapture();
            chunksRef.current = [];
            setError(captureText(reason));
        };
        // Sharing can end between the preview and the final countdown tick.
        if (sharedVideo?.readyState !== 'live') {
            abandonPreview('capture_ended');
            return;
        }
        try {
            recorder.start(1000);
        } catch {
            abandonPreview(sharedVideo.readyState === 'live' ? 'capture_failed' : 'capture_ended');
            return;
        }
        startedRecorderRef.current = recorder;
        setIsRecording(true);
    }, [captureText, releaseCapture]);

    const pauseRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.pause();
            setIsPaused(true);
        }
    }, []);

    const resumeRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
            mediaRecorderRef.current.resume();
            setIsPaused(false);
        }
    }, []);

    const resetRecording = useCallback(() => {
        // Stop everything if still running
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch { /* Reset still stops every source below. */ }
        }
        releaseCapture();
        setMediaBlobUrl(null);
        setError(null);
        chunksRef.current = [];
    }, [releaseCapture]);

    return {
        prepareRecording,
        beginRecording,
        stopRecording,
        pauseRecording,
        resumeRecording,
        resetRecording,
        isPreparing,
        isRecording,
        isPaused,
        mediaBlobUrl,
        error,
        setError,
        previewStream,
        fileExtension,
        // Face Cam exports
        isFaceCamEnabled,
        faceCamStream,
        toggleFaceCam,
        isMicEnabled,
        toggleMic
    };
};
