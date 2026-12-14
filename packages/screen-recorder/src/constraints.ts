export type RecordingQuality = 'high' | 'medium' | 'low';

export const QUALITY_PRESETS: Record<RecordingQuality, { width: number; height: number; videoBitsPerSecond: number }> = {
    high: { width: 3840, height: 2160, videoBitsPerSecond: 8_000_000 },
    medium: { width: 1920, height: 1080, videoBitsPerSecond: 5_000_000 },
    low: { width: 1280, height: 720, videoBitsPerSecond: 2_500_000 },
};

export function isSafariUserAgent(userAgent: string): boolean {
    return /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(userAgent);
}

/**
 * Video constraints for getDisplayMedia.
 *
 * Safari: sending width and height together has been reported to make WebKit
 * fall back to a low capture resolution, so only the width is requested and
 * Safari derives the height from the source aspect ratio.
 */
export function buildDisplayVideoConstraints(options: {
    quality: RecordingQuality;
    frameRate: number;
    safari: boolean;
}): MediaTrackConstraints {
    const preset = QUALITY_PRESETS[options.quality];
    if (options.safari) {
        return { width: { ideal: preset.width }, frameRate: { ideal: options.frameRate } };
    }
    return {
        displaySurface: 'monitor',
        width: { ideal: preset.width },
        height: { ideal: preset.height },
        frameRate: { ideal: options.frameRate },
    } as MediaTrackConstraints;
}
