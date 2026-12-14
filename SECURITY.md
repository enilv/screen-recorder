# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Report them privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability** (GitHub Security Advisories). Include what is affected (the site, the `@enilv/screen-recorder` package, or both), the version or commit, the browser and OS, and steps to reproduce.

You should get a first response within 7 days. Once a fix is available, the advisory will be published with credit to you unless you prefer otherwise.

## Supported versions

| Component | Supported |
| --- | --- |
| `@enilv/screen-recorder` | Latest released version |
| Site (www.1daytools.com) | The current deployment |

## How recordings are handled

Screen, camera and microphone streams are captured, composed and encoded entirely in the browser with `getDisplayMedia`, `getUserMedia`, canvas and `MediaRecorder`. The package and the site do not upload recordings or media streams anywhere; the finished file is handed to the user as a local download. Reports of anything that could expose a recording or a capture stream outside the user's browser are treated as high severity.
