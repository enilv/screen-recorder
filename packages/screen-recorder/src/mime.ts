/** Containers tried in order. MP4 first: it plays everywhere without conversion. */
export const DEFAULT_MIME_TYPES = [
    'video/mp4',
    'video/webm; codecs=vp9',
    'video/webm; codecs=vp8',
    'video/webm',
] as const;

/** Returns the first type the browser can record, or '' to let the browser choose. */
export function pickMimeType(
    isTypeSupported: (type: string) => boolean,
    candidates: readonly string[] = DEFAULT_MIME_TYPES,
): string {
    for (const type of candidates) {
        try {
            if (isTypeSupported(type)) return type;
        } catch {
            // Some engines throw on unknown parameters. Treat that as unsupported.
        }
    }
    return '';
}

export function isVideoContainer(type: string | undefined | null): type is string {
    return !!type && /^video\/(mp4|webm)(?:\s*;|$)/i.test(type);
}

export function extensionFor(type: string): 'mp4' | 'webm' {
    return /^video\/mp4(?:\s*;|$)/i.test(type) ? 'mp4' : 'webm';
}
