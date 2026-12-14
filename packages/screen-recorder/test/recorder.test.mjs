import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScreenRecorder, pickMimeType, extensionFor, buildDisplayVideoConstraints, isSafariUserAgent } from '../dist/index.js';
import { FakeAudioContext, FakeStream, FakeTrack, domError, makeEnvironment, makeRecorderClass } from './fakes.mjs';

const SAFARI_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const CHROME_UA = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('picks the first container the browser supports', () => {
    assert.equal(pickMimeType(t => t === 'video/webm; codecs=vp8' || t === 'video/webm'), 'video/webm; codecs=vp8');
    assert.equal(pickMimeType(() => false), '');
    assert.equal(pickMimeType(() => { throw new Error('boom'); }), '');
    assert.equal(extensionFor('video/mp4;codecs=avc1'), 'mp4');
    assert.equal(extensionFor('video/webm; codecs=vp9'), 'webm');
});

test('Safari gets width-only constraints; others get width and height', () => {
    assert.equal(isSafariUserAgent(SAFARI_UA), true);
    assert.equal(isSafariUserAgent(CHROME_UA), false);
    const safari = buildDisplayVideoConstraints({ quality: 'high', frameRate: 60, safari: true });
    assert.deepEqual(safari, { width: { ideal: 3840 }, frameRate: { ideal: 60 } });
    const chrome = buildDisplayVideoConstraints({ quality: 'medium', frameRate: 30, safari: false });
    assert.equal(chrome.height.ideal, 1080);
});

test('prepare, start and stop produce a result and release every track', async () => {
    const display = new FakeStream([new FakeTrack('video'), new FakeTrack('audio')]);
    const { env, advance } = makeEnvironment({ display });
    const recorder = new ScreenRecorder({ environment: env });
    const states = [];
    recorder.subscribe(() => states.push(recorder.getSnapshot().state));

    assert.equal(await recorder.prepare({ microphone: true }), true);
    const ready = recorder.getSnapshot();
    assert.equal(ready.state, 'ready');
    assert.equal(ready.micEnabled, true);
    // One video track plus one mixed audio track.
    assert.equal(ready.previewStream.getVideoTracks().length, 1);
    assert.equal(ready.previewStream.getAudioTracks().length, 1);

    assert.equal(recorder.start(), true);
    advance(5000);
    recorder.pause();
    advance(2000);
    recorder.resume();
    advance(1000);
    const result = await recorder.stop();

    assert.equal(result.extension, 'webm');
    assert.equal(result.partial, false);
    assert.equal(result.durationMs, 6000);
    assert.ok(result.blob.size > 0);
    assert.equal(recorder.getSnapshot().state, 'idle');
    assert.equal(recorder.getSnapshot().result, result);
    assert.ok(display.getTracks().every(t => t.readyState === 'ended'));
    assert.deepEqual([...new Set(states)].slice(0, 5), ['preparing', 'ready', 'recording', 'paused', 'stopping']);
});

test('uses the container the browser actually emitted', async () => {
    const recorderClass = makeRecorderClass({ supported: ['video/webm'], chunkType: 'video/mp4' });
    const { env } = makeEnvironment({ recorder: recorderClass });
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare();
    recorder.start();
    const result = await recorder.stop();
    assert.equal(result.extension, 'mp4');
});

test('a cancelled share picker rejects with "cancelled"', async () => {
    const { env } = makeEnvironment({ getDisplayMedia: async () => { throw domError('NotAllowedError'); } });
    const recorder = new ScreenRecorder({ environment: env });
    await assert.rejects(recorder.prepare(), { code: 'cancelled' });
    assert.equal(recorder.getSnapshot().state, 'idle');
    assert.equal(recorder.getSnapshot().error.code, 'cancelled');
});

test('refused constraints retry with basic video on the next explicit prepare', async () => {
    const seen = [];
    let fail = true;
    const { env } = makeEnvironment({
        getDisplayMedia: async constraints => {
            seen.push(constraints.video);
            if (fail) { fail = false; throw domError('OverconstrainedError'); }
            return new FakeStream([new FakeTrack('video')]);
        },
    });
    const recorder = new ScreenRecorder({ environment: env });
    await assert.rejects(recorder.prepare(), { code: 'overconstrained' });
    assert.equal(seen.length, 1, 'never reopens the picker on its own');
    assert.equal(await recorder.prepare(), true);
    assert.equal(seen[1], true);
});

test('sharing ended before start reports "ended" and does not start', async () => {
    const display = new FakeStream([new FakeTrack('video')]);
    const { env } = makeEnvironment({ display });
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare();
    display.getVideoTracks()[0].end();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(recorder.getSnapshot().error.code, 'ended');
    assert.equal(recorder.getSnapshot().state, 'idle');
    assert.equal(recorder.start(), false);
});

test('sharing ended while waiting for the microphone rejects with "ended"', async () => {
    const display = new FakeStream([new FakeTrack('video')]);
    const { env } = makeEnvironment({
        display,
        getUserMedia: () => new Promise(() => { }), // The permission prompt is never answered.
    });
    const recorder = new ScreenRecorder({ environment: env });
    const pending = recorder.prepare({ microphone: 'mic-1' });
    await new Promise(resolve => setTimeout(resolve, 0));
    display.getVideoTracks()[0].end();
    await assert.rejects(pending, { code: 'ended' });
    assert.equal(recorder.getSnapshot().state, 'idle');
});

test('stopping sharing during recording finishes the recording', async () => {
    const display = new FakeStream([new FakeTrack('video')]);
    const { env } = makeEnvironment({ display });
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare();
    recorder.start();
    const done = new Promise(resolve => recorder.subscribe(() => { if (recorder.getSnapshot().result) resolve(); }));
    display.getVideoTracks()[0].end();
    await done;
    assert.equal(recorder.getSnapshot().result.extension, 'webm');
    assert.equal(recorder.getSnapshot().error, null);
});

test('a second stop() waits for the same result', async () => {
    const { env } = makeEnvironment();
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare();
    recorder.start();
    const [a, b] = await Promise.all([recorder.stop(), recorder.stop()]);
    assert.ok(a);
    assert.equal(a, b);
});

test('an empty recording reports "empty" instead of a broken file', async () => {
    const { env } = makeEnvironment({ recorder: makeRecorderClass({ chunkData: null }) });
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare();
    recorder.start();
    assert.equal(await recorder.stop(), null);
    assert.equal(recorder.getSnapshot().error.code, 'empty');
});

test('a denied microphone does not block the screen recording', async () => {
    const { env } = makeEnvironment({ getUserMedia: async () => { throw domError('NotAllowedError'); } });
    const recorder = new ScreenRecorder({ environment: env });
    assert.equal(await recorder.prepare({ microphone: true }), true);
    assert.equal(recorder.getSnapshot().state, 'ready');
    assert.equal(recorder.getSnapshot().micEnabled, false);
    assert.equal(recorder.getSnapshot().error.code, 'microphone-failed');
});

test('reports "unsupported" without getDisplayMedia', async () => {
    const { env } = makeEnvironment();
    env.mediaDevices = {};
    const recorder = new ScreenRecorder({ environment: env });
    await assert.rejects(recorder.prepare(), { code: 'unsupported' });
});

test('prepare() during a recording is refused', async () => {
    const { env } = makeEnvironment();
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare();
    recorder.start();
    await assert.rejects(recorder.prepare(), { code: 'busy' });
    assert.equal(recorder.getSnapshot().state, 'recording');
    assert.equal(recorder.getSnapshot().error, null, 'the running recording is not reported as failed');
});

test('webcam stream goes to the compositor and is released on reset', async () => {
    const { env } = makeEnvironment();
    let compositor;
    const create = env.createCompositor;
    env.createCompositor = options => (compositor = create(options));
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.setWebcamEnabled(true);
    const cam = recorder.getSnapshot().webcamStream;
    assert.ok(cam);
    await recorder.prepare();
    assert.equal(compositor.webcam, cam);
    recorder.reset();
    assert.equal(recorder.getSnapshot().webcamStream, null);
    assert.ok(cam.getTracks().every(t => t.readyState === 'ended'));
});

test('compositor: false records the raw screen track', async () => {
    const display = new FakeStream([new FakeTrack('video')]);
    const { env } = makeEnvironment({ display });
    env.createCompositor = () => { throw new Error('should not be called'); };
    const recorder = new ScreenRecorder({ environment: env, compositor: false });
    await recorder.prepare({ systemAudio: false });
    assert.equal(recorder.getSnapshot().previewStream.getVideoTracks()[0], display.getVideoTracks()[0]);
});

test('displayConstraints replaces the default capture constraints', async () => {
    const { env, calls } = makeEnvironment({ userAgent: SAFARI_UA });
    const recorder = new ScreenRecorder({
        environment: env,
        displayConstraints: ({ quality, safari }) => ({ width: { ideal: safari ? 3840 : 1 }, height: { ideal: quality === 'low' ? 720 : 2160 } }),
    });
    await recorder.prepare({ quality: 'low' });
    assert.deepEqual(calls.display[0].video, { width: { ideal: 3840 }, height: { ideal: 720 } });
});

test('a microphone turned on during a recording without audio is still recorded', async () => {
    const display = new FakeStream([new FakeTrack('video')]); // No system audio.
    const { env } = makeEnvironment({ display });
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare({ systemAudio: false });
    const stream = recorder.getSnapshot().previewStream;
    assert.equal(stream.getAudioTracks().length, 1, 'the recorder gets an audio track up front');
    recorder.start();
    const ctx = FakeAudioContext.instances.at(-1);
    assert.equal(ctx.sources, 0);
    await recorder.setMicrophoneEnabled(true);
    assert.equal(ctx.sources, 1, 'the new microphone joins the running mix');
    assert.equal(recorder.getSnapshot().micEnabled, true);
});

test('a suspended audio context is resumed so the recording is not silent', async () => {
    FakeAudioContext.initialState = 'suspended';
    try {
        const { env } = makeEnvironment();
        const recorder = new ScreenRecorder({ environment: env });
        await recorder.prepare();
        const ctx = FakeAudioContext.instances.at(-1);
        assert.equal(ctx.resumed, 1);
        assert.equal(ctx.state, 'running');
    } finally {
        FakeAudioContext.initialState = 'running';
    }
});

test('a replaced microphone stream is released', async () => {
    const { env } = makeEnvironment();
    const recorder = new ScreenRecorder({ environment: env });
    await recorder.prepare({ microphone: true });
    // Simulate the microphone device going away, then turning it back on.
    const micTracks = [];
    env.mediaDevices.getUserMedia = async () => {
        const s = new FakeStream([new FakeTrack('audio')]);
        micTracks.push(s.getTracks()[0]);
        return s;
    };
    const oldMic = recorder['micStream'];
    oldMic.getTracks().forEach(t => { t.readyState = 'ended'; });
    await recorder.setMicrophoneEnabled(false);
    await recorder.setMicrophoneEnabled(true);
    assert.equal(micTracks.length, 1);
    assert.ok(oldMic.getTracks().every(t => t.readyState === 'ended'));
});
