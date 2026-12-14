import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ScreenRecorder, type PrepareOptions, type RecorderSnapshot, type RecordingResult, type ScreenRecorderOptions } from './recorder.ts';

export interface UseScreenRecorderResult extends RecorderSnapshot {
    /** Object URL for the latest result. Revoked automatically when replaced or on unmount. */
    resultUrl: string | null;
    isPreparing: boolean;
    isReady: boolean;
    isRecording: boolean;
    isPaused: boolean;
    /** Resolves true when ready. Errors are reported in `error`, never thrown. */
    prepare: (options?: PrepareOptions) => Promise<boolean>;
    start: () => boolean;
    pause: () => void;
    resume: () => void;
    stop: () => Promise<RecordingResult | null>;
    reset: () => void;
    clearError: () => void;
    setMicrophoneEnabled: (enabled: boolean) => Promise<void>;
    setWebcamEnabled: (enabled: boolean) => Promise<void>;
    /** The underlying recorder, for anything the hook does not expose. */
    recorder: ScreenRecorder;
}

/**
 * React binding for ScreenRecorder. Options are read once, on first render.
 */
export function useScreenRecorder(options?: ScreenRecorderOptions): UseScreenRecorderResult {
    const ref = useRef<ScreenRecorder | null>(null);
    if (!ref.current) ref.current = new ScreenRecorder(options);
    const recorder = ref.current;

    const snapshot = useSyncExternalStore(recorder.subscribe, recorder.getSnapshot, recorder.getSnapshot);

    // Release the screen, camera and microphone when the component unmounts.
    useEffect(() => () => recorder.reset(), [recorder]);

    const [resultUrl, setResultUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!snapshot.result) {
            setResultUrl(null);
            return;
        }
        const url = URL.createObjectURL(snapshot.result.blob);
        setResultUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [snapshot.result]);

    const prepare = useCallback(async (prepareOptions?: PrepareOptions) => {
        try {
            return await recorder.prepare(prepareOptions);
        } catch {
            return false; // Already in snapshot.error.
        }
    }, [recorder]);

    const actions = useMemo(() => ({
        start: () => recorder.start(),
        pause: () => recorder.pause(),
        resume: () => recorder.resume(),
        stop: () => recorder.stop(),
        reset: () => recorder.reset(),
        clearError: () => recorder.clearError(),
        setMicrophoneEnabled: (enabled: boolean) => recorder.setMicrophoneEnabled(enabled),
        setWebcamEnabled: (enabled: boolean) => recorder.setWebcamEnabled(enabled),
    }), [recorder]);

    return {
        ...snapshot,
        ...actions,
        prepare,
        resultUrl,
        isPreparing: snapshot.state === 'preparing',
        isReady: snapshot.state === 'ready',
        isRecording: snapshot.state === 'recording' || snapshot.state === 'paused',
        isPaused: snapshot.state === 'paused',
        recorder,
    };
}
