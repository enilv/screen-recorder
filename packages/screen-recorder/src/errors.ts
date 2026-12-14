export type ScreenRecorderErrorCode =
    /** The browser has no getDisplayMedia (old browser, insecure origin, most mobile browsers). */
    | 'unsupported'
    /** The user closed the share picker or denied screen capture. */
    | 'cancelled'
    /** The requested constraints were refused. The next prepare() automatically retries with basic constraints. */
    | 'overconstrained'
    /** Capture or preview could not start for another reason. */
    | 'capture-failed'
    /** Screen sharing ended (browser "Stop sharing" button, closed window) before recording started. */
    | 'ended'
    /** prepare() was called while a recording is in progress. */
    | 'busy'
    /** The recorder finished without any data. */
    | 'empty'
    /** Recording was interrupted and nothing usable was captured. */
    | 'interrupted-empty'
    /** Recording was interrupted; the result contains what was captured up to that point. */
    | 'interrupted-partial'
    /** Microphone permission was denied or the device failed. Recording continues without it. */
    | 'microphone-failed'
    /** Camera permission was denied or the device failed. */
    | 'camera-failed';

export class ScreenRecorderError extends Error {
    readonly code: ScreenRecorderErrorCode;
    readonly cause?: unknown;

    constructor(code: ScreenRecorderErrorCode, cause?: unknown) {
        super(cause instanceof Error && cause.message ? `${code}: ${cause.message}` : code);
        this.name = 'ScreenRecorderError';
        this.code = code;
        this.cause = cause;
    }
}

export function errorName(error: unknown): string {
    if (error && typeof error === 'object' && 'name' in error) return String((error as { name: unknown }).name);
    return '';
}
