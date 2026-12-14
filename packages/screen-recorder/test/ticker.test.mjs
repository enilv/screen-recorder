import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startFrameTicker } from '../dist/index.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('falls back to timers without Worker and stops cleanly', async () => {
    assert.equal(typeof globalThis.Worker, 'undefined');
    let frames = 0;
    const ticker = startFrameTicker(100, () => { frames++; });
    await wait(60);
    ticker.stop();
    const seen = frames;
    assert.ok(seen >= 3, `expected several frames, got ${seen}`);
    await wait(40);
    assert.equal(frames, seen, 'no frames after stop()');
});

test('uses a worker timer when available and falls back if the worker fails', async () => {
    const workers = [];
    globalThis.Worker = class {
        constructor(url) { this.url = url; this.terminated = false; workers.push(this); }
        postMessage(interval) { this.interval = interval; }
        terminate() { this.terminated = true; }
    };
    try {
        let frames = 0;
        const ticker = startFrameTicker(50, () => { frames++; });
        const worker = workers[0];
        assert.equal(worker.interval, 20);
        worker.onmessage();
        worker.onmessage();
        assert.equal(frames, 3, 'one immediate frame plus one per worker tick');

        worker.onerror(); // e.g. blocked by a Content-Security-Policy
        assert.equal(worker.terminated, true);
        const before = frames;
        await wait(50);
        assert.ok(frames > before, 'timer fallback keeps drawing');
        ticker.stop();
        const after = frames;
        await wait(50);
        assert.equal(frames, after);
    } finally {
        delete globalThis.Worker;
    }
});
