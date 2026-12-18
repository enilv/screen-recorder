import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import test from 'node:test';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../packages/screen-recorder/', import.meta.url));
const origin = 'https://screen-recorder-demo.invalid';

test('vanilla demo retries a cancelled share by keyboard, then downloads a playable recording', { timeout: 35000 }, async () => {
  const browser = await chromium.launch({ headless: true, channel: process.env.RECORDER_BROWSER_CHANNEL || undefined });
  try {
    const offOriginRequests = [];
    const context = await browser.newContext({ offline: true, acceptDownloads: true, viewport: { width: 920, height: 880 }, reducedMotion: 'reduce' });
    await context.route('**/*', async route => {
      const request = new URL(route.request().url());
      if (request.origin !== origin) {
        offOriginRequests.push(request.origin);
        return route.abort();
      }
      const path = resolve(root, '.' + request.pathname);
      if (!path.startsWith(resolve(root) + sep)) return route.abort();
      return route.fulfill({ path, contentType: path.endsWith('.js') ? 'text/javascript' : 'text/html' });
    });
    await context.addInitScript(() => {
      window.syntheticDisplayRequests = 0;
      Object.defineProperty(navigator, 'mediaDevices', { value: {
        getDisplayMedia: async () => {
          if (++window.syntheticDisplayRequests === 1) {
            return new Promise((_, reject) => {
              window.dismissSyntheticPicker = () => reject(new DOMException('Synthetic picker dismissal', 'NotAllowedError'));
            });
          }
          const canvas = document.createElement('canvas');
          canvas.width = 720;
          canvas.height = 405;
          const drawing = canvas.getContext('2d');
          const stream = canvas.captureStream(0);
          const [track] = stream.getVideoTracks();
          let frame = 0;
          const timer = setInterval(() => {
            if (track.readyState === 'ended') { clearInterval(timer); return; }
            drawing.fillStyle = '#1a3156';
            drawing.fillRect(0, 0, 720, 405);
            drawing.fillStyle = '#c6deff';
            drawing.font = '20px system-ui';
            drawing.fillText('SCREEN RECORDER  /  DEMO', 46, 75);
            drawing.fillStyle = '#fff';
            drawing.font = 'bold 50px system-ui';
            drawing.fillText('Browser capture', 46, 191);
            drawing.fillStyle = '#d4e5ff';
            drawing.font = '21px system-ui';
            drawing.fillText('Synthetic sample · no personal screen or audio', 46, 236);
            drawing.fillStyle = '#79bfff';
            drawing.fillRect(46, 314, 120 + (frame++ % 25) * 7, 6);
            track.requestFrame();
          }, 45);
          return stream;
        },
        getUserMedia: async () => { throw new Error('No camera or microphone allowed in this fixture'); },
      } });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/examples/vanilla/index.html');
    const choose = page.getByRole('button', { name: 'Choose screen' });
    await page.keyboard.press('Tab'); // Microphone → webcam → quality → Choose screen.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await choose.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => typeof window.dismissSyntheticPicker === 'function' &&
      document.activeElement === document.body);
    await page.evaluate(() => window.dismissSyntheticPicker());
    await page.getByRole('alert').getByText('Screen selection was cancelled.').waitFor();
    assert.equal(await choose.isEnabled(), true);
    assert.equal(await choose.evaluate(el => el === document.activeElement), true, 'the failed picker keeps the retry reachable with Enter');
    assert.equal(await page.evaluate(() => window.syntheticDisplayRequests), 1, 'no automatic retry');
    await page.keyboard.press('Enter');
    await page.getByRole('status').getByText('ready', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.syntheticDisplayRequests), 2);
    assert.equal(await page.getByRole('alert').count(), 0);
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.getByRole('status').getByText('recording', { exact: true }).waitFor();
    // Keep the optional README image long enough for the video controls to show a useful duration.
    await page.waitForTimeout(process.env.RECORDER_DEMO_SCREENSHOT ? 2500 : 550);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    const download = page.getByRole('link', { name: /^Download recording/ });
    await download.waitFor();
    const preview = page.locator('video[controls]');
    await page.waitForFunction(() => document.querySelector('video[controls]')?.readyState >= 2);
    const filename = await download.getAttribute('download');
    assert.match(filename, /^recording\.(mp4|webm)$/);
    assert.equal(await preview.getAttribute('src'), await download.getAttribute('href'));
    assert.equal(await page.getByRole('status').textContent(), 'Recording ready');
    const details = page.getByText('Download the file before resetting or closing this page.', { exact: true });
    assert.equal(await details.isVisible(), true, 'the temporary recording has an explicit next step');
    const mediaDownloadEvent = page.waitForEvent('download');
    await download.click();
    const mediaDownload = await mediaDownloadEvent;
    assert.equal(mediaDownload.suggestedFilename(), filename);
    assert.equal(await mediaDownload.failure(), null);
    const contents = await readFile(await mediaDownload.path());
    assert.ok(contents.length > 1024, 'downloaded file contains recorded media');
    if (filename.endsWith('.mp4')) assert.equal(contents.toString('ascii', 4, 8), 'ftyp');
    else assert.deepEqual([...contents.slice(0, 4)], [0x1a, 0x45, 0xdf, 0xa3]);
    assert.equal(await details.isVisible(), true, 'a started download does not claim the file was saved');
    if (process.env.RECORDER_DEMO_SCREENSHOT) {
      await preview.evaluate(video => video.play());
      await page.waitForFunction(() => document.querySelector('video[controls]')?.currentTime > 0.20);
      await preview.evaluate(video => video.pause());
      await page.mouse.move(0, 0);
      await page.locator('main').screenshot({ path: process.env.RECORDER_DEMO_SCREENSHOT, animations: 'disabled' });
    }
    await page.getByRole('button', { name: 'Reset' }).click();
    assert.equal(await download.count(), 0);
    assert.equal(await preview.count(), 0);
    assert.equal(await details.isVisible(), false);
    assert.equal(await page.getByRole('status').textContent(), 'idle');
    assert.deepEqual(offOriginRequests, [], 'the demo never attempts to send the recording off-origin');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
