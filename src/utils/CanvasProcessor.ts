export class CanvasProcessor {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private video: HTMLVideoElement;
    private animationFrameId: number | null = null;
    private watermarkText = "1daytools.com";

    private webcamVideo: HTMLVideoElement;
    private webcamStream: MediaStream | null = null;

    constructor() {
        this.canvas = document.createElement('canvas');
        const context = this.canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error("Could not get canvas context");
        this.ctx = context;

        this.video = document.createElement('video');
        this.video.autoplay = true;
        this.video.muted = true;
        this.video.playsInline = true;

        this.webcamVideo = document.createElement('video');
        this.webcamVideo.autoplay = true;
        this.webcamVideo.muted = true;
        this.webcamVideo.playsInline = true;
        // Mirror webcam for consistency with UI
        this.webcamVideo.style.transform = "scaleX(-1)";
    }

    setWebcamStream(stream: MediaStream | null) {
        this.webcamStream = stream;
        this.webcamVideo.srcObject = stream;
        if (stream) {
            this.webcamVideo.play().catch(console.error);
        } else {
            this.webcamVideo.pause();
        }
    }

    async startProcessing(sourceStream: MediaStream): Promise<MediaStream> {
        this.video.srcObject = sourceStream;

        // Wait for video to be ready and get actual dimensions
        await new Promise<void>((resolve, reject) => {
            const setupCanvas = () => {
                // Get actual video dimensions - use fallback if not available
                let actualWidth = this.video.videoWidth;
                let actualHeight = this.video.videoHeight;

                // On some Retina displays or browsers, videoWidth might be reported as 0 initially or logic pixels.
                // Trust track settings if they are high res.
                const videoTrack = sourceStream.getVideoTracks()[0];
                if (videoTrack) {
                    const settings = videoTrack.getSettings();
                    // If track settings provide higher resolution, likely the true source resolution
                    // Or if actualWidth is 0
                    if (settings.width && settings.height && (settings.width > actualWidth || actualWidth === 0)) {
                        actualWidth = settings.width;
                        actualHeight = settings.height;
                    }
                }

                // Final Fallback
                if (!actualWidth || !actualHeight) {
                    actualWidth = 1920;
                    actualHeight = 1080;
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

        // Capture at 60 FPS for smoother playback
        const stream = this.canvas.captureStream(60);
        return stream;
    }

    private processFrame = () => {
        if (!this.video.srcObject) return;

        // Dynamic Texturing: Check if video dimensions changed (e.g. metadata loaded late or screen resolution changed)
        const vw = this.video.videoWidth;
        const vh = this.video.videoHeight;

        if (vw > 0 && vh > 0 && (this.canvas.width !== vw || this.canvas.height !== vh)) {
            console.log(`CanvasProcessor: Resizing canvas from ${this.canvas.width}x${this.canvas.height} to ${vw}x${vh}`);
            this.canvas.width = vw;
            this.canvas.height = vh;
            // Context properties might be reset on resize, but specific styling is handled in draw methods.
            // Ensure smooth scaling is set (though usually we are 1:1)
            this.ctx.imageSmoothingEnabled = true;
            this.ctx.imageSmoothingQuality = 'high';
        }

        // Only draw if canvas has valid dimensions
        if (this.canvas.width > 0 && this.canvas.height > 0) {
            // Clear and fill background to prevent artifacts (green lines)
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.ctx.fillStyle = '#000000';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

            // Draw video frame at canvas size
            this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);

            // Draw Webcam Overlay if active
            if (this.webcamStream && this.webcamVideo.readyState >= 2) {
                this.drawWebcam();
            }

            this.drawWatermark();
        }

        this.animationFrameId = requestAnimationFrame(this.processFrame);
    };

    private drawWebcam() {
        const { width, height } = this.canvas;

        // Size: 20% of smallest dimension, or max 300px
        const size = Math.min(Math.min(width, height) * 0.25, 320);
        const margin = 20;

        // Bottom Right Position
        const x = width - size - margin;
        const y = height - size - margin;

        this.ctx.save();

        // Circular Clip
        this.ctx.beginPath();
        this.ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
        this.ctx.clip();

        // Draw Video (Mirrored logic handled manually since ctx.scale(-1, 1) flips everything)
        // To mirror just the image inside the circle:
        this.ctx.translate(x + size / 2, y + size / 2);
        this.ctx.scale(-1, 1);
        this.ctx.drawImage(this.webcamVideo, -size / 2, -size / 2, size, size); // Basic centering (assuming webcam is roughly square or we just crop center)

        // Optional: Border
        this.ctx.restore();

        // Draw Border (Need to restore state first to draw on top of clip or re-apply path)
        this.ctx.beginPath();
        this.ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 4;
        this.ctx.stroke();
    }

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

        this.webcamVideo.pause();
        this.webcamVideo.srcObject = null;
        this.webcamStream = null;

        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
}
