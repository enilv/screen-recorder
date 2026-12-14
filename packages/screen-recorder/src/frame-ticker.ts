export interface FrameTicker {
    stop(): void;
}

// Runs in a dedicated worker: worker timers keep firing when the page's tab is hidden,
// while requestAnimationFrame stops and main-thread timers are throttled to ~1/s.
const WORKER_SOURCE = 'let id;onmessage=e=>{clearInterval(id);if(e.data>0)id=setInterval(()=>postMessage(0),e.data)}';

/**
 * Calls `onFrame` about `fps` times per second, including while the tab is in the
 * background, which is exactly when a user switches to the window they are recording.
 * Uses a worker timer where available and falls back to setTimeout.
 */
export function startFrameTicker(fps: number, onFrame: () => void): FrameTicker {
    const interval = Math.max(1, Math.round(1000 / fps));
    let stopped = false;
    let fallbackId: ReturnType<typeof setTimeout> | null = null;

    const startFallback = () => {
        const loop = () => {
            if (stopped) return;
            onFrame();
            fallbackId = setTimeout(loop, interval);
        };
        loop();
    };

    let worker: Worker | null = null;
    let url: string | null = null;
    try {
        if (typeof Worker === 'function' && typeof Blob === 'function' && typeof URL?.createObjectURL === 'function') {
            url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
            worker = new Worker(url);
            worker.onmessage = () => { if (!stopped) onFrame(); };
            // A Content-Security-Policy without blob: workers fails here.
            worker.onerror = () => {
                worker?.terminate();
                worker = null;
                if (!stopped) startFallback();
            };
            worker.postMessage(interval);
            onFrame();
        }
    } catch {
        worker?.terminate();
        worker = null;
    }
    if (!worker) startFallback();

    return {
        stop() {
            if (stopped) return;
            stopped = true;
            if (fallbackId !== null) clearTimeout(fallbackId);
            worker?.terminate();
            worker = null;
            if (url) URL.revokeObjectURL(url);
        },
    };
}
