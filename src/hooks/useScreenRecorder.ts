import { useState, useRef, useCallback } from 'react';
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

    // A prepared recorder is inactive, so its tracks need an explicit release path.
    const releaseCapture = useCallback(() => {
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
        setFaceCamStream(null);
        setIsFaceCamEnabled(false);
        setIsMicEnabled(false);
        setPreviewStream(null);
        setIsRecording(false);
        setIsPaused(false);
        setIsPreparing(false);
    }, []);

    const stopRecording = useCallback(() => {
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
            recorder.stop();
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
                console.error("Failed to enable Mic:", err);
                setError("Could not access microphone. Please check permissions.");
                setIsMicEnabled(false);
            }
        }
    }, [isMicEnabled]);

    // Toggle Face Cam
    const toggleFaceCam = useCallback(async () => {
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
                faceCamStreamRef.current = stream;
                setFaceCamStream(stream);
                setIsFaceCamEnabled(true);
                if (canvasProcessorRef.current) {
                    canvasProcessorRef.current.setWebcamStream(stream);
                }
            } catch (err: any) {
                console.error("Failed to enable Face Cam:", err);
                setError("Could not access camera. Please check permissions.");
                // Ensure state is off
                setIsFaceCamEnabled(false);
            }
        }
    }, [isFaceCamEnabled, faceCamStream]);

    // Phase 1: Prepare everything but don't start recording yet
    const prepareRecording = useCallback(async (micId?: string, quality: RecordingQuality = 'high', bitrate?: number) => {
        try {
            setError(null);
            setMediaBlobUrl(null);
            setIsPreparing(true);
            // Default mic state based on selection
            setIsMicEnabled(!!micId && micId !== 'none');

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

            // 1. Get Screen Stream
            let displayStream: MediaStream;

            if (isSafari) {
                // Safari-Specific Strategy: "Native Resolution Match"
                // Avoids 'resizeMode' and 'displaySurface' which cause failures or downscaling
                // Requests high 'ideal' values to encourage max logical resolution (usually 1440p on Retina)
                try {
                    console.log("[ScreenRecorder] Applying Safari-optimized constraints");
                    displayStream = await navigator.mediaDevices.getDisplayMedia({
                        video: {
                            // Requesting 4K ideal prompts Safari to give the max available logical resolution
                            // without forcing a crash or downscale behavior seen with strict constraints
                            width: { ideal: 3840 },
                            height: { ideal: 2160 },
                            frameRate: { ideal: 60 }
                        },
                        audio: true
                    });
                } catch (err) {
                    console.warn("Safari high-res constraints failed, falling back to basic:", err);
                    // Absolute fallback for Safari
                    displayStream = await navigator.mediaDevices.getDisplayMedia({
                        video: true,
                        audio: true
                    });
                }
            } else {
                // Chrome/Edge/Firefox Strategy: "Force 4K Crispness"
                // Uses resizeMode: "none" to prevent browser downscaling optimization
                try {
                    console.log("[ScreenRecorder] Applying Chrome/Standard-optimized constraints");
                    displayStream = await navigator.mediaDevices.getDisplayMedia({
                        video: {
                            displaySurface: "monitor",
                            width: { ideal: settings.width },
                            height: { ideal: settings.height },
                            frameRate: { ideal: 60 },
                            resizeMode: "none" // Key for Chrome sharpness
                        } as any,
                        audio: true
                    });
                } catch (err) {
                    console.warn("Chrome high-quality failed, retrying standard:", err);
                    try {
                        displayStream = await navigator.mediaDevices.getDisplayMedia({
                            video: {
                                displaySurface: "monitor",
                                width: { ideal: settings.width },
                                height: { ideal: settings.height },
                                frameRate: { ideal: 60 }
                            },
                            audio: true
                        });
                    } catch (retryErr) {
                        console.warn("Standard failed, fallback to minimal:", retryErr);
                        displayStream = await navigator.mediaDevices.getDisplayMedia({
                            video: true,
                            audio: true
                        });
                    }
                }
            }

            // Log actual stream settings for debugging
            const videoTrack = displayStream.getVideoTracks()[0];
            if (videoTrack) {
                const trackSettings = videoTrack.getSettings();
                console.log(`[ScreenRecorder] ${isSafari ? 'Safari' : 'Standard'} Stream Captured: ${trackSettings.width}x${trackSettings.height} @ ${trackSettings.frameRate}fps`);
            }

            displayStreamRef.current = displayStream;

            // 2. Process through canvas for watermark (now async - waits for video to be ready)
            // Uses actual video dimensions to preserve aspect ratio
            const processedStream = await canvasProcessorRef.current!.startProcessing(displayStream);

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
                    micStream = await navigator.mediaDevices.getUserMedia({
                        audio: {
                            deviceId: micId ? { exact: micId } : undefined,
                            echoCancellation: true,
                            noiseSuppression: true,
                            autoGainControl: true
                        }
                    });
                    micStreamRef.current = micStream;
                } catch (e) {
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
            if (!videoTrack || videoTrack.readyState === 'ended') {
                throw new Error('Screen sharing ended. Please select a screen again.');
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

            mediaRecorder.ondataavailable = (event) => {
                if (mediaRecorderRef.current !== mediaRecorder) return;
                if (event.data.size > 0) {
                    console.log(`[ScreenRecorder] chunk available: ${event.data.size} bytes`);
                    chunksRef.current.push(event.data);
                } else {
                    console.warn("[ScreenRecorder] empty chunk received");
                }
            };

            mediaRecorder.onstop = () => {
                if (mediaRecorderRef.current !== mediaRecorder) return;
                // Determine extension based on mimeType
                const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
                setFileExtension(ext);

                const blob = new Blob(chunksRef.current, { type: mimeType });
                const url = URL.createObjectURL(blob);
                setMediaBlobUrl(url);

                releaseCapture();
            };

            // Handle browser "Stop sharing" button
            displayStream.getVideoTracks()[0].onended = () => {
                if (mediaRecorderRef.current?.state === 'inactive') {
                    setError('Screen sharing ended. Please select a screen again.');
                }
                stopRecording();
            };

            setIsPreparing(false);
            // Now ready for countdown, then beginRecording()

        } catch (err: any) {
            console.error("Error preparing recording:", err);
            releaseCapture();
            if (err.name === 'NotAllowedError') {
                setError('Screen sharing was cancelled or denied. Please select a screen to record.');
            } else {
                setError(err.message || 'Failed to start recording. Please try again.');
            }
        }
    }, [isFaceCamEnabled, faceCamStream, releaseCapture, stopRecording]);

    // Phase 2: Actually start recording
    const beginRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
            mediaRecorderRef.current.start(1000);
            startedRecorderRef.current = mediaRecorderRef.current;
            setIsRecording(true);
        }
    }, []);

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
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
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
