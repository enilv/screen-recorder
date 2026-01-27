import { useState, useRef, useCallback } from 'react';
import { CanvasProcessor } from '../utils/CanvasProcessor';

export type RecordingQuality = 'high' | 'medium' | 'low';

interface UseScreenRecorderReturn {
    prepareRecording: (micId?: string, quality?: RecordingQuality) => Promise<void>;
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
}

export const useScreenRecorder = (): UseScreenRecorderReturn => {
    const [isPreparing, setIsPreparing] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [mediaBlobUrl, setMediaBlobUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const audioContextRef = useRef<AudioContext | null>(null);
    const canvasProcessorRef = useRef<CanvasProcessor>(new CanvasProcessor());

    // Store streams for cleanup
    const displayStreamRef = useRef<MediaStream | null>(null);
    const processedStreamRef = useRef<MediaStream | null>(null);
    const micStreamRef = useRef<MediaStream | null>(null);

    // Phase 1: Prepare everything but don't start recording yet
    const prepareRecording = useCallback(async (micId?: string, quality: RecordingQuality = 'high') => {
        try {
            setError(null);
            setMediaBlobUrl(null);
            setIsPreparing(true);
            chunksRef.current = [];

            const qualitySettings = {
                high: { width: 1920, height: 1080, bits: 5000000 },
                medium: { width: 1280, height: 720, bits: 2500000 },
                low: { width: 854, height: 480, bits: 1000000 }
            };
            const settings = qualitySettings[quality];

            // 1. Get Screen Stream
            const displayStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    displaySurface: "monitor",
                    width: { ideal: settings.width },
                    height: { ideal: settings.height },
                    frameRate: { ideal: 30 }
                },
                audio: true
            });
            displayStreamRef.current = displayStream;

            // 2. Process through canvas for watermark (now async - waits for video to be ready)
            // Uses actual video dimensions to preserve aspect ratio
            const processedStream = await canvasProcessorRef.current.startProcessing(displayStream);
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
            setPreviewStream(finalStream);

            // 6. Create MediaRecorder (but don't start!)
            const mimeType = MediaRecorder.isTypeSupported('video/webm; codecs=vp9')
                ? 'video/webm; codecs=vp9'
                : 'video/webm';

            const mediaRecorder = new MediaRecorder(finalStream, {
                mimeType,
                videoBitsPerSecond: settings.bits
            });
            mediaRecorderRef.current = mediaRecorder;

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    chunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const blob = new Blob(chunksRef.current, { type: 'video/webm' });
                const url = URL.createObjectURL(blob);
                setMediaBlobUrl(url);
                setIsRecording(false);
                setIsPaused(false);
                setIsPreparing(false);
                setPreviewStream(null);

                canvasProcessorRef.current.stopProcessing();

                if (audioContextRef.current) {
                    audioContextRef.current.close();
                    audioContextRef.current = null;
                }

                displayStreamRef.current?.getTracks().forEach(track => track.stop());
                processedStreamRef.current?.getTracks().forEach(track => track.stop());
                micStreamRef.current?.getTracks().forEach(track => track.stop());
            };

            // Handle browser "Stop sharing" button
            displayStream.getVideoTracks()[0].onended = () => {
                stopRecording();
            };

            setIsPreparing(false);
            // Now ready for countdown, then beginRecording()

        } catch (err: any) {
            console.error("Error preparing recording:", err);
            setIsPreparing(false);
            if (err.name === 'NotAllowedError') {
                setError('Screen sharing was cancelled or denied. Please select a screen to record.');
            } else {
                setError(err.message || 'Failed to start recording. Please try again.');
            }
        }
    }, []);

    // Phase 2: Actually start recording
    const beginRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
            mediaRecorderRef.current.start(1000);
            setIsRecording(true);
        }
    }, []);

    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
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
        canvasProcessorRef.current.stopProcessing();
        displayStreamRef.current?.getTracks().forEach(track => track.stop());
        processedStreamRef.current?.getTracks().forEach(track => track.stop());
        micStreamRef.current?.getTracks().forEach(track => track.stop());

        setMediaBlobUrl(null);
        setError(null);
        setPreviewStream(null);
        setIsRecording(false);
        setIsPaused(false);
        setIsPreparing(false);
    }, []);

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
        previewStream
    };
};
