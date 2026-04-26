# Manual Test Plan

## Prerequisites

Complete the README OAuth and Extension ID checklist before mock or quota testing. Set `.env` to `EXTENSION_ORIGIN=chrome-extension://<actual-extension-id>`, restart the backend after env changes, and sign in before expecting backend analysis, mock findings, or quota behavior.

## Backend

1. Run `npm run dev:server`.
2. Open `http://localhost:8787/health`.
3. Confirm the response is `{"ok":true}`.

## Extension Build

1. Run `npm run build:extension`.
2. Confirm `dist/extension/manifest.json` exists.
3. Load `dist/extension` in Chrome using Developer Mode.

## YouTube Fixture Paths

Use these fixture categories:

- Video with English captions and a phrase such as "old endpoint" for mock mode.
- Video with English captions and no expected findings.
- Video without captions.

For reliable mock-mode testing, testers may need a controlled or private captioned YouTube video containing `old endpoint` or `outdated demo claim`.

## Quota Test Setup

1. Start the backend with `DEMO_DAILY_SCAN_LIMIT=1 npm run dev:server`.
2. Open a captioned YouTube watch page with the extension loaded and signed in.
3. Let one transcript chunk scan successfully.
4. Continue playback until a second chunk or request reaches the backend.
5. Confirm the popup shows "Demo limit reached".

## Expected Behaviors

- Opening a YouTube watch page starts scanning automatically.
- The content script emits transcript chunks near the current playback position instead of sending the whole transcript at once.
- If signed out, the popup shows "Sign in" and starts Google OAuth when clicked.
- Videos without transcripts show a quiet no-transcript state in the popup.
- Mock-mode outdated text shows an in-page "Updated info found" toast.
- Clicking the toast opens the side panel.
- The side panel shows original claim, updated answer, confidence, supersession explanation, and two source links.
- Reaching the demo quota shows "Demo limit reached" in the popup.
