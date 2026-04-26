# Manual Test Plan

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

## Expected Behaviors

- Opening a YouTube watch page starts scanning automatically.
- The content script emits transcript chunks near the current playback position instead of sending the whole transcript at once.
- If signed out, the popup shows "Sign in" and starts Google OAuth when clicked.
- Videos without transcripts show a quiet no-transcript state in the popup.
- Mock-mode outdated text shows an in-page "Updated info found" toast.
- Clicking the toast opens the side panel.
- The side panel shows original claim, updated answer, confidence, supersession explanation, and two source links.
- Reaching the demo quota shows "Demo limit reached" in the popup.
