import { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { CanvasProcessor } from '../utils/CanvasProcessor';
import {
    ScreenRecorder,
    type RecorderSnapshot,
    type ScreenRecorderErrorCode,
} from '../../packages/screen-recorder/src/index';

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

// Site copy for each recorder error. Device errors are handled by the toggles below.
const ERROR_MESSAGE_KEYS: Partial<Record<ScreenRecorderErrorCode, string>> = {
    unsupported: 'capture_unsupported',
    cancelled: 'capture_cancelled',
    overconstrained: 'capture_basic_retry',
    'capture-failed': 'capture_failed',
    busy: 'capture_failed',
    ended: 'capture_ended',
    empty: 'capture_empty',
    'interrupted-empty': 'capture_interrupted_empty',
    'interrupted-partial': 'capture_interrupted_partial',
};

const MIC_ERROR = 'Could not access microphone. Please check permissions.';
const CAMERA_ERROR = 'Could not access camera. Please check permissions.';

function createRecorder() {
    return new ScreenRecorder({
        // The site's own canvas pipeline adds the 1daytools.com watermark and the face cam.
        environment: {
            createCompositor: () => {
                const processor = new CanvasProcessor();
                return {
                    start: stream => processor.startProcessing(stream),
                    setWebcamStream: stream => processor.setWebcamStream(stream),
                    stop: () => processor.stopProcessing(),
                };
            },
        },
        // Constraints verified on the live site. Safari always asks for the largest capture.
        displayConstraints: ({ quality, frameRate, safari }) => {
            if (safari) return { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: frameRate } };
            const size = { high: [3840, 2160], medium: [1920, 1080], low: [1280, 720] }[quality];
            return { displaySurface: 'monitor', width: { ideal: size[0] }, height: { ideal: size[1] }, frameRate: { ideal: frameRate } } as MediaTrackConstraints;
        },
    });
}

export const useScreenRecorder = (): UseScreenRecorderReturn => {
    const captureText = useTranslations('Hero');
    const captureTextRef = useRef(captureText);
    captureTextRef.current = captureText;

    const recorderRef = useRef<ScreenRecorder | null>(null);
    if (!recorderRef.current) recorderRef.current = createRecorder();
    const recorder = recorderRef.current;

    const [snapshot, setSnapshot] = useState<RecorderSnapshot>(recorder.getSnapshot());
    const [mediaBlobUrl, setMediaBlobUrl] = useState<string | null>(null);
    const [fileExtension, setFileExtension] = useState<string>('webm');
    const [error, setError] = useState<string | null>(null);

    // Mirror the recorder into React state. Recording URLs are not revoked: the page keeps
    // recent recordings available for download.
    useEffect(() => {
        let last = recorder.getSnapshot();
        const sync = () => {
            const next = recorder.getSnapshot();
            const previous = last;
            last = next;
            setSnapshot(next);
            if (next.result !== previous.result) {
                if (next.result) {
                    setFileExtension(next.result.extension);
                    setMediaBlobUrl(URL.createObjectURL(next.result.blob));
                } else {
                    setMediaBlobUrl(null);
                }
            }
            if (next.error !== previous.error) {
                if (!next.error) setError(null);
                else {
                    const key = ERROR_MESSAGE_KEYS[next.error.code];
                    if (key) setError(captureTextRef.current(key));
                }
            }
        };
        const unsubscribe = recorder.subscribe(sync);
        return () => {
            // Stop the screen, camera and microphone; a late stop callback publishes nothing.
            unsubscribe();
            recorder.reset();
        };
    }, [recorder]);

    const prepareRecording = useCallback(async (micId?: string, quality: RecordingQuality = 'high', bitrate?: number) => {
        try {
            await recorder.prepare({
                quality,
                videoBitsPerSecond: bitrate || undefined,
                microphone: micId && micId !== 'none' ? micId : false,
            });
        } catch {
            // The recorder already published the error.
        }
    }, [recorder]);

    const beginRecording = useCallback(() => { recorder.start(); }, [recorder]);
    const stopRecording = useCallback(() => { void recorder.stop(); }, [recorder]);
    const pauseRecording = useCallback(() => recorder.pause(), [recorder]);
    const resumeRecording = useCallback(() => recorder.resume(), [recorder]);
    const resetRecording = useCallback(() => recorder.reset(), [recorder]);

    // A failed device request shows its message; a request made stale by Stop shows nothing.
    const withDeviceError = useCallback(async (code: ScreenRecorderErrorCode, message: string, request: Promise<void>) => {
        const before = recorder.getSnapshot().error;
        await request;
        const after = recorder.getSnapshot().error;
        if (after && after !== before && after.code === code) setError(message);
    }, [recorder]);

    const toggleMic = useCallback(
        () => withDeviceError('microphone-failed', MIC_ERROR, recorder.setMicrophoneEnabled(!recorder.getSnapshot().micEnabled)),
        [recorder, withDeviceError],
    );
    const toggleFaceCam = useCallback(
        () => withDeviceError('camera-failed', CAMERA_ERROR, recorder.setWebcamEnabled(!recorder.getSnapshot().webcamStream)),
        [recorder, withDeviceError],
    );

    const { state } = snapshot;
    return {
        prepareRecording,
        beginRecording,
        stopRecording,
        pauseRecording,
        resumeRecording,
        resetRecording,
        isPreparing: state === 'preparing',
        isRecording: state === 'recording' || state === 'paused' || state === 'stopping',
        isPaused: state === 'paused',
        mediaBlobUrl,
        error,
        setError,
        previewStream: snapshot.previewStream,
        fileExtension,
        isFaceCamEnabled: !!snapshot.webcamStream,
        faceCamStream: snapshot.webcamStream,
        toggleFaceCam,
        isMicEnabled: snapshot.micEnabled,
        toggleMic,
    };
};
