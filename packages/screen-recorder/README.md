# @enilv/screen-recorder

Screen recording for the browser, with the edge cases already handled.

- Screen + system audio + microphone, mixed into one track
- Webcam overlay (circle, rounded or square, any corner) and optional watermark
- Two-phase start: `prepare()` shows a preview, `start()` records, so you can show a countdown in between
- MP4 when the browser can, WebM otherwise, and the file extension follows what the browser actually produced
- Careful cleanup: cancelled pickers, the browser's "Stop sharing" button, permission prompts answered after the user moved on, and empty or interrupted recordings all end in a clear state and release the camera, microphone and screen
- Framework-agnostic core, plus a React hook
- Keeps recording while the recorder's own tab is in the background (frames are driven by a worker timer, not `requestAnimationFrame`)
- No dependencies

Extracted from the [1daytools screen recorder](https://www.1daytools.com), where these edge cases were found in production.

## Install

```sh
npm install @enilv/screen-recorder
```

## Usage

```ts
import { ScreenRecorder } from '@enilv/screen-recorder';

const recorder = new ScreenRecorder({
  compositor: { webcam: { position: 'bottom-right', shape: 'circle' } },
});

recorder.subscribe(() => {
  const { state, error, previewStream } = recorder.getSnapshot();
  previewVideo.srcObject = previewStream;
  if (error) console.warn(error.code);
});

// Must be called from a user gesture (click).
if (await recorder.prepare({ quality: 'high', microphone: true })) {
  recorder.start();
}

// Later
const result = await recorder.stop();
if (result) download(result.blob, `recording.${result.extension}`);
```

### React

```tsx
import { useScreenRecorder } from '@enilv/screen-recorder/react';

function Recorder() {
  const rec = useScreenRecorder();
  return (
    <>
      {!rec.isRecording && <button onClick={async () => (await rec.prepare({ microphone: true })) && rec.start()}>Record</button>}
      {rec.isRecording && <button onClick={() => rec.stop()}>Stop</button>}
      {rec.resultUrl && <a href={rec.resultUrl} download={`recording.${rec.result!.extension}`}>Download</a>}
      {rec.error && <p>{messages[rec.error.code]}</p>}
    </>
  );
}
```

The hook never throws: errors are in `rec.error`. The object URL in `resultUrl` is revoked for you.

## Demo

A dependency-free demo lives in [`examples/vanilla`](examples/vanilla/index.html):

```sh
npm install && npm run build
npx serve .   # then open http://localhost:3000/examples/vanilla/
```

## API

### `new ScreenRecorder(options?)`

| Option | Default | |
| --- | --- | --- |
| `compositor` | `{}` | Canvas compositing options, or `false` to record the raw screen track (lower CPU, no webcam overlay or watermark) |
| `compositor.webcam` | | `{ position, sizeRatio, maxSize, shape, mirror, border }` |
| `compositor.watermark` | `false` | `{ text, position, fontFamily }` |
| `compositor.frameRate` | `60` | |
| `mimeTypes` | mp4, webm vp9, webm vp8, webm | Containers to try, in order |
| `timeslice` | `1000` | ms between data chunks |

### Methods

| | |
| --- | --- |
| `prepare(options?)` | Opens the screen picker and builds the preview. `options`: `quality` (`'high' \| 'medium' \| 'low'`), `videoBitsPerSecond`, `frameRate`, `systemAudio`, `microphone` (`true` or a deviceId). Resolves `true` when ready, `false` if superseded; rejects with `ScreenRecorderError`. |
| `start()` | Starts recording. Returns `false` if it could not. |
| `pause()` / `resume()` | |
| `stop()` | Resolves with `{ blob, mimeType, extension, partial, durationMs }` or `null`. Before `start()`, cancels the preview. |
| `setMicrophoneEnabled(on)` | Works before and during recording. |
| `setWebcamEnabled(on)` | Works before and during recording. |
| `reset()` | Stops everything and clears the result and error. |
| `subscribe(fn)` / `getSnapshot()` | `{ state, error, previewStream, micEnabled, webcamStream, result }`. Works with `useSyncExternalStore`. |

### Error codes

| Code | Meaning |
| --- | --- |
| `unsupported` | No `getDisplayMedia` (insecure origin, most mobile browsers) |
| `cancelled` | The user closed the picker or denied capture |
| `overconstrained` | Constraints were refused. The next `prepare()` retries with basic constraints; the picker is never reopened automatically |
| `ended` | Sharing stopped before recording started |
| `capture-failed` | Anything else while starting |
| `busy` | `prepare()` while recording |
| `empty` / `interrupted-empty` | Nothing usable was recorded |
| `interrupted-partial` | Recording was interrupted; `result` holds what was captured |
| `microphone-failed` / `camera-failed` | Non-fatal; recording continues without that device |

## Browser support

| | Screen | System audio | Notes |
| --- | --- | --- | --- |
| Chrome / Edge (desktop) | ✓ | Tab audio; full system audio on Windows and ChromeOS | MP4 on recent versions |
| Firefox (desktop) | ✓ | ✗ | WebM |
| Safari (macOS) | ✓ | ✗ | Requests width only to avoid a WebKit low-resolution fallback |
| Mobile browsers | ✗ | | `getDisplayMedia` is not available |

## Testing

```sh
npm test
```

The tests run in Node against fake media APIs, so the recording lifecycle (cancel, end, interrupt, double stop) is checked without a browser.

## License

MIT
