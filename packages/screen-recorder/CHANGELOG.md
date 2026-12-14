# Changelog

All notable changes to `@enilv/screen-recorder` are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/).

## [0.1.0] - Unreleased

Initial release, extracted from the recording code of the [1daytools screen recorder](https://www.1daytools.com/web-screen-recorder).

### Added

- `ScreenRecorder`: framework-agnostic recorder built on `getDisplayMedia` and `MediaRecorder`, with a `subscribe()` / `getSnapshot()` store compatible with `useSyncExternalStore`.
- Two-phase start: `prepare()` opens the picker and builds a preview, `start()` begins recording.
- Mixing of system audio and microphone into a single track; microphone and webcam can be toggled before and during recording.
- Canvas compositor with webcam overlay (position, size, shape, mirror, border) and optional text watermark, or `compositor: false` to record the raw screen track.
- Container selection (MP4 first, then WebM VP9/VP8) with the file extension taken from what the browser actually produced.
- Typed `ScreenRecorderError` codes for cancelled pickers, refused constraints, streams ended before recording, empty and interrupted recordings, and non-fatal microphone or camera failures.
- Cleanup of all capture tracks when sharing is cancelled, stopped from the browser UI, or fails, including permission prompts answered after the user moved on.
- Safari workaround that requests width only, avoiding a WebKit low-resolution fallback.
- Frames are drawn from a worker timer (`startFrameTicker`), so recording keeps moving while the recorder's tab is in the background; falls back to timers when workers are blocked.
- The recording always carries an audio track, so a microphone turned on mid-recording is captured; a suspended `AudioContext` is resumed to avoid silent audio.
- React hook `useScreenRecorder` at `@enilv/screen-recorder/react`.
- Tests that run in Node against fake media APIs.

[0.1.0]: https://github.com/enilv/screen-recorder/tree/main/packages/screen-recorder
