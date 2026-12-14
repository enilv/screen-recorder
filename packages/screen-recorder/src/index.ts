export { ScreenRecorder } from './recorder.ts';
export type {
    PrepareOptions,
    RecorderEnvironment,
    RecorderSnapshot,
    RecorderState,
    RecordingResult,
    ScreenRecorderOptions,
} from './recorder.ts';
export { CanvasCompositor } from './compositor.ts';
export type { Compositor, CompositorOptions, Corner, WatermarkOptions, WebcamOverlayOptions } from './compositor.ts';
export { ScreenRecorderError } from './errors.ts';
export { startFrameTicker } from './frame-ticker.ts';
export type { FrameTicker } from './frame-ticker.ts';
export type { ScreenRecorderErrorCode } from './errors.ts';
export { buildDisplayVideoConstraints, isSafariUserAgent, QUALITY_PRESETS } from './constraints.ts';
export type { RecordingQuality } from './constraints.ts';
export { DEFAULT_MIME_TYPES, extensionFor, pickMimeType } from './mime.ts';

/** True when this browser can capture the screen at all. */
export function isScreenRecordingSupported(): boolean {
    return typeof globalThis.navigator?.mediaDevices?.getDisplayMedia === 'function'
        && typeof globalThis.MediaRecorder === 'function';
}
