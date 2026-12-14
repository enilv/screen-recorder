export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface WatermarkOptions {
    text: string;
    position?: Corner;
    /** CSS font family. Size is derived from the video height. */
    fontFamily?: string;
}

export interface WebcamOverlayOptions {
    position?: Corner;
    /** Overlay size relative to the shorter video side. Default 0.25. */
    sizeRatio?: number;
    /** Maximum overlay size in pixels. Default 320. */
    maxSize?: number;
    shape?: 'circle' | 'rounded' | 'rect';
    /** Mirror the camera image like a selfie view. Default true. */
    mirror?: boolean;
    /** Border around the overlay. Default white, 4px. Set false to disable. */
    border?: { color: string; width: number } | false;
}

export interface CompositorOptions {
    /** Frame rate of the composed stream. Default 60. */
    frameRate?: number;
    /** Text drawn on every frame. Off by default. */
    watermark?: WatermarkOptions | false;
    webcam?: WebcamOverlayOptions;
    /** Fill behind the screen frame. Default '#000000'. */
    background?: string;
}

export interface Compositor {
    start(source: MediaStream): Promise<MediaStream>;
    setWebcamStream(stream: MediaStream | null): void;
    stop(): void;
}

const MARGIN = 20;

/**
 * Draws the shared screen onto a canvas, optionally with a webcam overlay and a
 * watermark, and exposes the canvas as a MediaStream for recording.
 */
export class CanvasCompositor implements Compositor {
    private readonly options: CompositorOptions;
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly video: HTMLVideoElement;
    private readonly webcamVideo: HTMLVideoElement;
    private webcamStream: MediaStream | null = null;
    private animationFrameId: number | null = null;
    private session = 0;
    private cancelPendingStart: (() => void) | null = null;

    constructor(options: CompositorOptions = {}, doc: Document = document) {
        this.options = options;
        this.canvas = doc.createElement('canvas');
        const context = this.canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('Could not get a 2D canvas context');
        this.ctx = context;
        this.video = createHiddenVideo(doc);
        this.webcamVideo = createHiddenVideo(doc);
    }

    setWebcamStream(stream: MediaStream | null): void {
        this.webcamStream = stream;
        this.webcamVideo.srcObject = stream;
        if (stream) this.webcamVideo.play().catch(() => { /* Drawn once it can play. */ });
        else this.webcamVideo.pause();
    }

    async start(source: MediaStream): Promise<MediaStream> {
        this.cancelPendingStart?.();
        const session = ++this.session;
        this.video.srcObject = source;
        const track = source.getVideoTracks()[0];
        const isCurrent = () => session === this.session && this.video.srcObject === source && track?.readyState === 'live';

        await new Promise<void>((resolve, reject) => {
            let settled = false;
            let playing = false;
            let timeoutId: ReturnType<typeof setTimeout> | null = null;
            const finish = (error?: Error) => {
                if (settled) return;
                settled = true;
                if (timeoutId !== null) clearTimeout(timeoutId);
                if (this.video.onloadedmetadata === onMetadata) this.video.onloadedmetadata = null;
                if (this.video.onerror === onError) this.video.onerror = null;
                track?.removeEventListener('ended', onEnded);
                if (this.cancelPendingStart === cancel) this.cancelPendingStart = null;
                if (error) reject(error);
                else resolve();
            };
            const cancel = () => finish(new Error('Screen preview was cancelled'));
            const onEnded = () => finish(new Error('Screen sharing ended'));
            const onError = () => finish(new Error('Failed to load the screen stream'));
            const onMetadata = () => {
                if (settled || playing) return;
                if (!isCurrent()) return onEnded();
                playing = true;
                this.resizeToSource(source);
                if (timeoutId !== null) clearTimeout(timeoutId);
                // play() may never settle after sharing is interrupted.
                timeoutId = setTimeout(() => finish(new Error('Screen preview did not start')), 5000);
                this.video.play().then(() => {
                    if (settled) return;
                    if (!isCurrent()) return onEnded();
                    this.drawFrame();
                    finish();
                }, (error: unknown) => finish(error instanceof Error ? error : new Error(String(error))));
            };

            this.cancelPendingStart = cancel;
            this.video.onloadedmetadata = onMetadata;
            this.video.onerror = onError;
            track?.addEventListener('ended', onEnded);
            // Some browsers never fire loadedmetadata for an already-ready stream.
            timeoutId = setTimeout(() => {
                if (this.video.readyState >= 1) onMetadata();
                else finish(new Error('Screen preview could not load'));
            }, 1000);
            if (!isCurrent()) onEnded();
        });

        if (!isCurrent()) throw new Error('Screen sharing ended');
        return this.canvas.captureStream(this.options.frameRate ?? 60);
    }

    stop(): void {
        this.session += 1;
        this.cancelPendingStart?.();
        if (this.animationFrameId !== null) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        this.video.pause();
        this.video.srcObject = null;
        this.webcamVideo.pause();
        this.webcamVideo.srcObject = null;
        this.webcamStream = null;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    private resizeToSource(source: MediaStream): void {
        let width = this.video.videoWidth;
        let height = this.video.videoHeight;
        // On some HiDPI setups videoWidth starts at 0 or in CSS pixels; track settings carry the real size.
        const settings = source.getVideoTracks()[0]?.getSettings();
        if (settings?.width && settings.height && (settings.width > width || width === 0)) {
            width = settings.width;
            height = settings.height;
        }
        this.canvas.width = width || 1920;
        this.canvas.height = height || 1080;
    }

    private drawFrame = (): void => {
        if (!this.video.srcObject) return;
        const { videoWidth: vw, videoHeight: vh } = this.video;
        if (vw > 0 && vh > 0 && (this.canvas.width !== vw || this.canvas.height !== vh)) {
            // The shared window was resized or the source resolution changed.
            this.canvas.width = vw;
            this.canvas.height = vh;
            this.ctx.imageSmoothingEnabled = true;
            this.ctx.imageSmoothingQuality = 'high';
        }
        const { width, height } = this.canvas;
        if (width > 0 && height > 0) {
            this.ctx.fillStyle = this.options.background ?? '#000000';
            this.ctx.fillRect(0, 0, width, height);
            this.ctx.drawImage(this.video, 0, 0, width, height);
            if (this.webcamStream && this.webcamVideo.readyState >= 2) this.drawWebcam();
            if (this.options.watermark) this.drawWatermark(this.options.watermark);
        }
        this.animationFrameId = requestAnimationFrame(this.drawFrame);
    };

    private drawWebcam(): void {
        const o = this.options.webcam ?? {};
        const { width, height } = this.canvas;
        const size = Math.min(Math.min(width, height) * (o.sizeRatio ?? 0.25), o.maxSize ?? 320);
        const { x, y } = place(o.position ?? 'bottom-right', width, height, size, size, MARGIN);
        const shape = o.shape ?? 'circle';
        const border = o.border === undefined ? { color: '#ffffff', width: 4 } : o.border;

        // Crop the camera image to a centered square.
        const cw = this.webcamVideo.videoWidth || size;
        const ch = this.webcamVideo.videoHeight || size;
        const side = Math.min(cw, ch);
        const sx = (cw - side) / 2;
        const sy = (ch - side) / 2;

        this.ctx.save();
        this.shapePath(shape, x, y, size);
        this.ctx.clip();
        this.ctx.translate(x + size / 2, y + size / 2);
        if (o.mirror ?? true) this.ctx.scale(-1, 1);
        this.ctx.drawImage(this.webcamVideo, sx, sy, side, side, -size / 2, -size / 2, size, size);
        this.ctx.restore();

        if (border) {
            this.shapePath(shape, x, y, size);
            this.ctx.strokeStyle = border.color;
            this.ctx.lineWidth = border.width;
            this.ctx.stroke();
        }
    }

    private shapePath(shape: 'circle' | 'rounded' | 'rect', x: number, y: number, size: number): void {
        this.ctx.beginPath();
        if (shape === 'circle') this.ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
        else if (shape === 'rounded') roundRect(this.ctx, x, y, size, size, size * 0.12);
        else this.ctx.rect(x, y, size, size);
    }

    private drawWatermark(w: WatermarkOptions): void {
        const { width, height } = this.canvas;
        const fontSize = Math.max(12, Math.floor(height * 0.018));
        const padY = Math.floor(fontSize * 0.5);
        const padX = Math.floor(fontSize * 0.8);
        this.ctx.save();
        this.ctx.font = `600 ${fontSize}px ${w.fontFamily ?? 'Inter, sans-serif'}`;
        this.ctx.textBaseline = 'middle';
        this.ctx.textAlign = 'left';
        const boxW = this.ctx.measureText(w.text).width + padX * 2;
        const boxH = fontSize + padY * 2;
        const { x, y } = place(w.position ?? 'top-right', width, height, boxW, boxH, Math.floor(height * 0.015));
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        this.ctx.beginPath();
        roundRect(this.ctx, x, y, boxW, boxH, 6);
        this.ctx.fill();
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        this.ctx.fillText(w.text, x + padX, y + boxH / 2 + 1);
        this.ctx.restore();
    }
}

function createHiddenVideo(doc: Document): HTMLVideoElement {
    const video = doc.createElement('video');
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    return video;
}

export function place(corner: Corner, width: number, height: number, w: number, h: number, margin: number) {
    const x = corner.endsWith('right') ? width - w - margin : margin;
    const y = corner.startsWith('bottom') ? height - h - margin : margin;
    return { x, y };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    const c = ctx as CanvasRenderingContext2D & { roundRect?: (x: number, y: number, w: number, h: number, r: number) => void };
    if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
}
