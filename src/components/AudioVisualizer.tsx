import { useEffect, useRef } from 'react';

interface AudioVisualizerProps {
    stream: MediaStream | null;
    isRecording: boolean;
}

export function AudioVisualizer({ stream, isRecording }: AudioVisualizerProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rafIdRef = useRef<number | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const historyRef = useRef<number[]>([]);

    useEffect(() => {
        if (!stream) return;

        // Check if stream has audio tracks
        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) {
            console.warn("AudioVisualizer: No audio tracks found in stream.");
            return;
        }

        // Initialize Audio Context
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        const audioCtx = new AudioContext();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;

        try {
            const source = audioCtx.createMediaStreamSource(stream);
            source.connect(analyser);

            audioContextRef.current = audioCtx;
            analyserRef.current = analyser;
            sourceRef.current = source;
        } catch (err) {
            console.error("AudioVisualizer: Failed to create media stream source", err);
        }

        return () => {
            if (audioContextRef.current) {
                audioContextRef.current.close();
            }
        };
    }, [stream]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        // Use offsetWidth for actual display size
        const width = canvas.offsetWidth;
        const height = canvas.offsetHeight;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);

        const bufferLength = analyserRef.current ? analyserRef.current.frequencyBinCount : 128;
        const dataArray = new Uint8Array(bufferLength);

        // Initialize History
        const historyLength = Math.ceil(width / 2); // 1 point every 2 pixels
        if (historyRef.current.length === 0) {
            historyRef.current = new Array(historyLength).fill(0);
        }

        // Gradient
        const gradient = ctx.createLinearGradient(0, 0, width, 0);
        gradient.addColorStop(0, '#fb7185'); // Rose-400
        gradient.addColorStop(0.5, '#fbbf24'); // Amber-400
        gradient.addColorStop(1, '#60a5fa'); // Blue-400

        const drawRollingWave = () => {
            ctx.clearRect(0, 0, width, height);

            if (!stream || !audioContextRef.current) {
                // Standby Line (Breathing)
                const time = Date.now() / 1000;
                const breathe = Math.sin(time * 3) * 2;

                ctx.beginPath();
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                const y = height / 2;
                ctx.moveTo(10, y + breathe);
                ctx.lineTo(width - 10, y + breathe);
                ctx.stroke();

                rafIdRef.current = requestAnimationFrame(drawRollingWave);
                return;
            }

            // Get current volume/amplitude
            if (analyserRef.current) {
                analyserRef.current.getByteTimeDomainData(dataArray);
            }

            // Calculate RMS (Volume) for this frame
            let sum = 0;
            for (let i = 0; i < bufferLength; i++) {
                const x = (dataArray[i] - 128) / 128.0;
                sum += x * x;
            }
            const rms = Math.sqrt(sum / bufferLength);

            // Boost sensitivity (x5) and clamp
            const sensitivity = 5.0;
            const value = Math.min(rms * sensitivity, 1.0);

            // Update History (Scroll Left)
            const history = historyRef.current;
            history.shift();
            history.push(value);

            // Draw Rolling Wave
            ctx.lineWidth = 2;
            ctx.strokeStyle = gradient;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.shadowBlur = 10;
            ctx.shadowColor = 'rgba(251, 113, 133, 0.4)';

            ctx.beginPath();

            const centerY = height / 2;
            const step = width / historyLength;

            // Draw top line
            for (let i = 0; i < historyLength; i++) {
                const v = history[i];
                const h = v * height * 0.8; // Max 80% height
                const x = i * step;
                const y = centerY - (h / 2);

                if (i === 0) ctx.moveTo(x, y);
                else {
                    const prevX = (i - 1) * step;
                    const prevY = centerY - (history[i - 1] * height * 0.8 / 2);
                    const cpX = (prevX + x) / 2;
                    ctx.quadraticCurveTo(prevX, prevY, cpX, (prevY + y) / 2);
                    ctx.lineTo(x, y);
                }
            }

            // Draw bottom reflection
            for (let i = historyLength - 1; i >= 0; i--) {
                const v = history[i];
                const h = v * height * 0.8;
                const x = i * step;
                const y = centerY + (h / 2);
                ctx.lineTo(x, y);
            }

            ctx.closePath();
            ctx.fillStyle = gradient;
            ctx.globalAlpha = 0.6;
            ctx.fill();
            ctx.globalAlpha = 1.0;

            ctx.stroke();

            rafIdRef.current = requestAnimationFrame(drawRollingWave);
        }

        drawRollingWave();

        return () => {
            if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
        };
    }, [stream, isRecording]);

    return (
        <div className={`relative w-full h-16 bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 overflow-hidden transition-all duration-500 ${isRecording ? 'opacity-100 transform translate-y-0' : 'opacity-50 transform scale-95'}`}>
            <canvas
                ref={canvasRef}
                className="w-full h-full block"
                width={300}
                height={64}
            />

            {/* On Air Badge */}
            <div className={`absolute top-2 right-2 flex items-center gap-1.5 bg-black/40 px-2 py-0.5 rounded-full transition-opacity ${isRecording ? 'opacity-100' : 'opacity-0'}`}>
                <div className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
                <span className="text-[10px] text-white/90 font-bold tracking-wider">REC</span>
            </div>
        </div>
    );
}
