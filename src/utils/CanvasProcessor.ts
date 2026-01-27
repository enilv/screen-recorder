export class CanvasProcessor {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private video: HTMLVideoElement;
    private animationFrameId: number | null = null;
    private watermarkText = "1daytools.com";

    constructor() {
        this.canvas = document.createElement('canvas');
        const context = this.canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error("Could not get canvas context");
        this.ctx = context;

        this.video = document.createElement('video');
        this.video.autoplay = true;
        this.video.muted = true;
        this.video.playsInline = true;
    }

    async startProcessing(sourceStream: MediaStream): Promise<MediaStream> {
        this.video.srcObject = sourceStream;

        // Wait for video to be ready and get actual dimensions
        await new Promise<void>((resolve, reject) => {
            const setupCanvas = () => {
                // Get actual video dimensions - use fallback if not available
                let actualWidth = this.video.videoWidth;
                let actualHeight = this.video.videoHeight;

                // Fallback to track settings if video dimensions not ready
                if (!actualWidth || !actualHeight) {
                    const videoTrack = sourceStream.getVideoTracks()[0];
                    if (videoTrack) {
                        const settings = videoTrack.getSettings();
                        actualWidth = settings.width || 1920;
                        actualHeight = settings.height || 1080;
                    } else {
                        actualWidth = 1920;
                        actualHeight = 1080;
                    }
                }

                this.canvas.width = actualWidth;
                this.canvas.height = actualHeight;

                console.log(`CanvasProcessor: Using dimensions ${actualWidth}x${actualHeight}`);
            };

            this.video.onloadedmetadata = () => {
                setupCanvas();
                this.video.play()
                    .then(() => {
                        this.processFrame();
                        resolve();
                    })
                    .catch(reject);
            };

            this.video.onerror = () => {
                reject(new Error("Failed to load video stream"));
            };

            // Timeout fallback
            setTimeout(() => {
                if (this.video.readyState >= 2) {
                    setupCanvas();
                    this.video.play().catch(() => { });
                    this.processFrame();
                    resolve();
                } else if (this.video.readyState >= 1) {
                    // Even if not fully loaded, try with track settings
                    setupCanvas();
                    this.video.play().catch(() => { });
                    this.processFrame();
                    resolve();
                }
            }, 1000);
        });

        const stream = this.canvas.captureStream(30);
        return stream;
    }

    private processFrame = () => {
        if (!this.video.srcObject) return;

        // Only draw if canvas has valid dimensions
        if (this.canvas.width > 0 && this.canvas.height > 0) {
            // Draw video frame at canvas size
            this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
            this.drawWatermark();
        }

        this.animationFrameId = requestAnimationFrame(this.processFrame);
    };

    private drawWatermark() {
        const { width, height } = this.canvas;
        if (width <= 0 || height <= 0) return;

        const fontSize = Math.max(12, Math.floor(height * 0.018));
        const paddingVertical = Math.floor(fontSize * 0.5);
        const paddingHorizontal = Math.floor(fontSize * 0.8);

        this.ctx.save();

        this.ctx.font = `600 ${fontSize}px Inter, sans-serif`;
        this.ctx.textBaseline = 'middle';
        this.ctx.textAlign = 'right';

        const text = this.watermarkText;
        const textMetrics = this.ctx.measureText(text);
        const textWidth = textMetrics.width;

        const boxWidth = textWidth + (paddingHorizontal * 2);
        const boxHeight = fontSize + (paddingVertical * 2);

        const margin = Math.floor(height * 0.015);
        const boxX = width - boxWidth - margin;
        const boxY = margin;
        const textX = boxX + boxWidth - paddingHorizontal;
        const textY = boxY + (boxHeight / 2) + 1;

        // Draw Background Box
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        this.ctx.beginPath();
        const ctx = this.ctx as any;
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 6);
        } else {
            this.ctx.rect(boxX, boxY, boxWidth, boxHeight);
        }
        this.ctx.fill();

        // Draw Text
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        this.ctx.fillText(text, textX, textY);

        this.ctx.restore();
    }

    stopProcessing() {
        if (this.animationFrameId !== null) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        this.video.pause();
        this.video.srcObject = null;

        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
}
