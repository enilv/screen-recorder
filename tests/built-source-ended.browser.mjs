import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const prefix = '/web-screen-recorder';
const origin = 'https://recorder-fixture.invalid';
const staticRoot = resolve('.next/static');

for (const settings of ['valid', 'blocked', 'malformed']) test(`built recorder finalizes a video download: ${settings} settings`, { timeout: 20000 }, async () => {
  const browser = await chromium.launch({ headless: true, channel: process.env.RECORDER_BROWSER_CHANNEL || undefined });
  try {
    const context = await browser.newContext({ offline: true, viewport: { width: 768, height: 820 } });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === prefix + '/en') {
        const body = await readFile(resolve('.next/server/app/en.html'));
        return route.fulfill({ contentType: 'text/html', body });
      }
      if (url.pathname.startsWith(prefix + '/_next/static/')) {
        const file = resolve(staticRoot, decodeURIComponent(url.pathname.slice((prefix + '/_next/static/').length)));
        if (file.startsWith(staticRoot + sep)) return route.fulfill({ path: file });
      }
      return route.fulfill({ status: 404, body: '' });
    });
    await context.addInitScript((settings) => {
      if (settings === 'blocked') {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('fixture storage disabled', 'SecurityError'); } });
      } else if (settings === 'malformed') {
        localStorage.setItem('recorder_countdown_duration', '2oops');
        localStorage.setItem('recorder_bitrate', '-1');
      } else {
        localStorage.setItem('recorder_countdown_duration', '1');
      }
      window.captureCount = 0;
      Object.defineProperty(navigator, 'mediaDevices', { value: {
        enumerateDevices: async () => [],
        getDisplayMedia: async () => {
          window.captureCount++;
          const canvas = document.createElement('canvas');
          canvas.width = 80;
          canvas.height = 60;
          const paint = canvas.getContext('2d');
          const stream = canvas.captureStream(0);
          const [track] = stream.getVideoTracks();
          window.fixtureTrack = track;
          let frame = 0;
          const timer = setInterval(() => {
            if (track.readyState === 'ended') return clearInterval(timer);
            paint.fillStyle = frame++ % 2 ? 'red' : 'blue';
            paint.fillRect(0, 0, 80, 60);
            track.requestFrame();
          }, 40);
          return stream;
        },
      } });
    }, settings);

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + prefix + '/en');
    const seconds = settings === 'valid' ? 1 : 3;
    await page.getByRole('button', { name: `${seconds}초 카운트`, exact: true }).waitFor({ timeout: 4500 });
    if (settings !== 'valid') {
      await page.getByRole('button', { name: 'Auto Bitrate', exact: true }).waitFor({ timeout: 4500 });
    }
    await page.getByRole('button', { name: 'Start Recording', exact: true }).click({ timeout: 4500 });
    await page.getByTitle('Stop Recording', { exact: true }).waitFor({ timeout: 7000 });
    // Use a real canvas stream and the stock MediaRecorder. Only emulate the OS's
    // "stop sharing" boundary: calling MediaStreamTrack.stop() normally emits no event.
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      window.fixtureTrack.stop();
      window.fixtureTrack.dispatchEvent(new Event('ended'));
    });
    const download = page.getByRole('link', { name: 'Download video', exact: true });
    await download.waitFor({ timeout: 6000 });
    const recorded = await download.evaluate(async link => {
      const blob = await (await fetch(link.href)).blob();
      return { type: blob.type, size: blob.size, filename: link.download };
    });
    assert.ok(recorded.size > 0);
    assert.match(recorded.type, /^video\/(mp4|webm)/);
    assert.ok(recorded.filename.endsWith(recorded.type.includes('mp4') ? '.mp4' : '.webm'));
    assert.deepEqual(await page.evaluate(() => [window.captureCount, window.fixtureTrack.readyState]), [1, 'ended']);
    if (settings === 'malformed') {
      assert.deepEqual(await page.evaluate(() => [localStorage.getItem('recorder_countdown_duration'), localStorage.getItem('recorder_bitrate')]), ['2oops', '-1']);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
