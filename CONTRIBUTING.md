# Contributing

Thanks for helping. This repository contains two things:

- `packages/screen-recorder/`: the `@enilv/screen-recorder` npm package
- the rest: the Next.js site at <https://www.1daytools.com/web-screen-recorder>

Most library fixes belong in the package. Site-only changes (UI, copy, translations, SEO) belong in `src/`.

## Setup

Requires Node.js 20 or later.

```sh
git clone https://github.com/enilv/screen-recorder.git
cd screen-recorder

# Site
npm install
npm run dev        # http://localhost:3000/web-screen-recorder

# Package
cd packages/screen-recorder
npm ci
```

Optional: `npm run hooks:install` in the repository root enables git hooks that run the type check before commit and push.

## Running tests

Package (this is what CI runs, on Node 20 and 22):

```sh
cd packages/screen-recorder
npm test           # tsc build, then node --test test/*.test.mjs
npm run typecheck
```

Site:

```sh
npm run lint                   # tsc --noEmit
node --test tests/*.test.mjs
```

The `tests/*.browser.mjs` files drive a real Chromium through Playwright and need `playwright` and `esbuild` installed locally; they are not required for most changes.

Screen capture cannot be fully automated, so please also try your change by hand in at least one browser and say which one in the pull request.

## Coding conventions

- TypeScript, strict mode. Use UTF-8, LF line endings and a final newline (see `.editorconfig`), and match the indentation of the file you are editing (most existing TypeScript uses 4 spaces).
- The package has **no runtime dependencies** and must stay framework-agnostic. React code lives only in `src/react.ts` and is exposed through the `./react` entry point.
- Tests use Node's built-in `node:test` and `node:assert/strict` and are written as `.mjs` files. Package tests use the fakes in `test/fakes.mjs` instead of a browser.
- Every cleanup path matters: when capture is cancelled, ended by the browser, or fails, all tracks (screen, camera, microphone) must be stopped and the state must end up clear. Add a test for the path you change.
- Browser workarounds should carry a short comment naming the browser and the behaviour being worked around.
- User-facing text on the site goes through `next-intl`. Add new strings to every file in `src/messages/` (en, ko, ja, zh); an English placeholder in the other languages is fine if you cannot translate.
- Keep pull requests focused on one change.

## Reporting browser-specific bugs

Recording behaviour differs a lot between browsers and operating systems, so a report is only reproducible with these details. Please use the bug report form and include:

- Browser and exact version (for example Chrome 131.0.6778.86, from `chrome://version` or About)
- Operating system and version (for example macOS 15.1, Windows 11 23H2)
- What you shared: entire screen, window or tab, and whether system audio, microphone or webcam was on
- What happened and what you expected
- Steps to reproduce
- Errors from the browser console (DevTools > Console)
- For the package: the package version and the options passed to `ScreenRecorder` and `prepare()`

## Pull request checklist

- [ ] The change is focused and described in the PR
- [ ] `npm test` passes in `packages/screen-recorder` (if the package changed)
- [ ] `npm run lint` and `node --test tests/*.test.mjs` pass (if the site changed)
- [ ] New behaviour or bug fixes have a test
- [ ] Tested by hand in at least one browser (listed in the PR)
- [ ] `packages/screen-recorder/CHANGELOG.md` updated under "Unreleased" for package changes
- [ ] New site strings added to all locales in `src/messages/`

## Releases

Package releases are tagged `screen-recorder@<version>` and listed in [packages/screen-recorder/CHANGELOG.md](packages/screen-recorder/CHANGELOG.md).

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
