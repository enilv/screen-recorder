# screen-recorder

A free, private screen recorder that runs entirely in the browser, and the open-source library behind it.

- **Live site:** [1daytools screen recorder](https://www.1daytools.com/web-screen-recorder) (part of [1daytools.com](https://www.1daytools.com))
- **Package:** [`@enilv/screen-recorder`](packages/screen-recorder/README.md), a framework-agnostic screen recording library with a React hook

Recordings are captured, composed and saved in the browser. Nothing is uploaded.

## The package

`@enilv/screen-recorder` wraps `getDisplayMedia` and `MediaRecorder` and handles the parts that usually go wrong in production: cancelled screen pickers, the browser's "Stop sharing" button, late permission prompts, interrupted or empty recordings, and MP4/WebM container differences. It mixes system audio and microphone into one track and can overlay a webcam. It has no runtime dependencies.

```ts
import { ScreenRecorder } from '@enilv/screen-recorder';

const recorder = new ScreenRecorder();
if (await recorder.prepare({ microphone: true })) recorder.start(); // call from a click
const result = await recorder.stop(); // { blob, mimeType, extension, ... }
```

See [packages/screen-recorder/README.md](packages/screen-recorder/README.md) for installation, the full API, error codes and browser support.

## Try the minimal demo

The [vanilla example](packages/screen-recorder/examples/vanilla/index.html) uses
the core package without React or Next.js. Pick a screen, record, preview the
result and download it. The preview is temporary: download it before resetting or
closing the tab. From the repository root:

```sh
cd packages/screen-recorder
npm ci
npm run build
python3 -m http.server --bind 127.0.0.1 8080
```

Open <http://127.0.0.1:8080/examples/vanilla/> in a desktop browser.
To try it without sharing anything private, keep **Microphone** and **Webcam
overlay** off and choose a blank browser tab or a test window. **Start**,
wait through the countdown, **Stop**, then play the preview and download the file.

The screenshot uses a synthetic test recording, not a personal desktop.

![Vanilla demo with an in-browser video preview and a download link](docs/vanilla-demo.png)

## Repository layout

| Path | Contents |
| --- | --- |
| `packages/screen-recorder/` | The npm package: TypeScript source (`src/`), Node tests against fake media APIs (`test/`), README and changelog |
| `src/` | The Next.js site: app routes (`app/`), UI components (`components/`), the recording hook (`hooks/`), canvas compositing (`utils/`), i18n setup (`i18n/`) and translations (`messages/` in en, ko, ja, zh) |
| `tests/` | Tests for the site (`*.test.mjs`, run with Node) and browser checks (`*.browser.mjs`) |
| `.githooks/` | Optional git hooks that run the type check before commit and push |

## Running the site

Requires Node.js 20 or later.

```sh
npm install
npm run dev
```

The site is served under a base path, so open <http://localhost:3000/web-screen-recorder>. Screen capture needs a secure context; `localhost` counts as one.

Other scripts:

```sh
npm run lint    # TypeScript type check (tsc --noEmit)
npm run build   # production build
node --test tests/*.test.mjs   # site tests
```

## Running the package tests

```sh
cd packages/screen-recorder
npm ci
npm test        # builds with tsc, then runs node --test
```

## Verify the demo in a browser

The browser check runs the vanilla page in Chromium, feeds it a generated
video stream instead of capturing the desktop, and checks that the playback and
download work. It checks the file's container signature and confirms that reset
removes the preview and download link. The operating system's screen picker and
Safari are not covered by this check.

From the repository root, after building the package as above:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/vanilla-demo.browser.mjs
```

## Contributing

Bug reports, especially browser- and OS-specific ones, are very welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). To report a security issue, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
