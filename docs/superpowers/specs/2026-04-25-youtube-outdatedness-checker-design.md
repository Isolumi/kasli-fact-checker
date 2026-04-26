# YouTube Outdatedness Checker Design

Date: 2026-04-25
Status: Ready for user review

## Context

The product is a Chrome extension that runs while a user watches YouTube and alerts them when a claim appears to be out of date. The target is not broad "truth checking" alone. The core use case is detecting claims that may have been accurate when a video was published but have since been superseded by newer events, research, data, product versions, policies, prices, or documentation.

Adjacent tools exist, but they do not appear to cleanly cover this exact shape:

- Fact-checking extensions such as Factcheckit and TruthLens verify selected text or pages with citations.
- YouTube-specific tools such as PopUpFactCheck focus on real-time video fact-checking.
- Stale-page extensions such as Stale News Warning and Is This Outdated? mostly warn from article/page age.
- Perplexity's UnCovered showcase demonstrates right-click fact checking with citations.

This prototype should prove a narrower product loop: while watching a YouTube video, detect a time-sensitive claim, determine whether newer evidence supersedes it, and show a concise update with sources.

Reference links:

- https://factcheckit.io/
- https://usetruthlens.com/
- https://www.popupfactcheck.com/
- https://chromewebstore.google.com/detail/stale-news-warning/leimdfebooadifmdaofhjkplmpiimlpg
- https://chrome-stats.com/d/cknmanjinooafpklaeepamnfgdpokfai
- https://docs.perplexity.ai/docs/cookbook/showcase/uncovered

## Goals

- Build a hackathon/demo prototype, not a production SaaS.
- Start with YouTube videos only.
- Auto-scan when a YouTube video opens and keep scanning new transcript/caption chunks as playback continues.
- Work across general-purpose content, accepting that precision depends on conservative alert gating.
- Use a cloud-assisted backend for claim detection, search-grounded evidence lookup, Google OAuth verification, and quota control.
- Use real Google OAuth with a minimal user model and no billing.
- Show only high-confidence alerts.
- Present each finding with the original claim, updated answer, 2-3 newer source links, confidence, and a short explanation of why the newer source supersedes the claim.

## Non-Goals

- No web article, blog, social feed, PDF, or non-YouTube monitoring in v1.
- No saved history page in v1.
- No desktop notifications in v1.
- No inline transcript timeline markers in v1.
- No billing, teams, admin controls, or production retention policy.
- No full automated YouTube end-to-end test suite for the prototype.

## Recommended Approach

Use a Chrome Manifest V3 extension plus a lightweight backend API.

The extension stays thin: it detects YouTube video sessions, extracts captions/transcript, manages current scan state, shows findings, and handles the sign-in flow. The backend owns the harder and more changeable work: user verification, quotas, AI/search provider calls, outdatedness judgment, and response formatting.

This approach protects provider API keys, avoids putting complex analysis logic in the extension, and leaves room to improve the analysis pipeline without re-publishing the extension for every change.

## Architecture

The prototype has four main components:

1. YouTube content script
   - Detects the active YouTube video ID and video metadata.
   - Reads available captions/transcript from the page when possible.
   - Batches text into timestamped transcript chunks.
   - Sends chunks to the extension core.
   - Renders in-page toast/banner UI when the extension reports a strong finding.

2. Extension service worker and UI
   - Maintains the current video scan session.
   - Coordinates Google sign-in.
   - Sends authenticated scan requests to the backend.
   - Stores only current-session findings in extension storage.
   - Exposes popup status states: signed out, scanning, no findings, findings available, paused, scan unavailable, quota reached.
   - Opens a side panel for current-video finding details.

3. Lightweight backend API
   - Verifies Google OAuth identity.
   - Maintains a minimal user record.
   - Applies demo quota/rate limits.
   - Validates transcript chunk size and request shape.
   - Runs claim extraction and outdatedness analysis.
   - Calls the search-grounded AI provider.
   - Returns normalized findings to the extension.

4. Search-grounded AI provider
   - Searches current web evidence for candidate claims.
   - Returns source-cited judgments.
   - Must provide enough source detail for the backend to enforce citation and confidence requirements.

## Data Flow

1. User opens a YouTube video.
2. Content script detects the video and notifies the service worker.
3. If signed out, the extension prompts Google OAuth.
4. The extension starts a scan session for the active video.
5. The content script extracts available caption/transcript text and emits timestamped chunks.
6. The service worker sends each chunk, video ID, video title/channel if available, and auth token/session credentials to the backend.
7. Backend validates the request and quota.
8. Backend extracts checkable, time-sensitive candidate claims.
9. Backend asks the search-grounded AI provider whether newer evidence supersedes any candidate claim.
10. Backend gates low-confidence or weakly sourced results.
11. Extension receives findings, shows a small toast/banner for high-confidence findings, and adds details to the current-video side panel.
12. When the video changes, the extension resets current-session findings and starts a new scan session.

## Outdatedness Logic

The backend pipeline should be conservative:

1. Segment transcript chunks into timestamped snippets, likely 30-90 seconds each.
2. Extract checkable claims.
3. Ignore jokes, opinions, vague commentary, subjective claims, and claims without a time-sensitive dimension.
4. Classify the outdatedness type:
   - Newer event or status changed the claim.
   - Newer research, data, or consensus changed the best available answer.
   - Version-sensitive advice changed, such as software APIs, product behavior, prices, or policies.
5. Search for current evidence using a web-grounded model.
6. Return a finding only when newer evidence clearly supersedes the video claim.
7. Require 2-3 credible source links for each visible finding.

The prototype can use a single synchronous "analyze transcript chunk" endpoint. A job queue can be added later if latency or provider timeouts become problematic.

## Finding Schema

Each visible finding should include:

- `videoId`
- `timestampStart`
- `timestampEnd`
- `originalClaim`
- `updatedAnswer`
- `supersessionExplanation`
- `sources`, with title, URL, publisher/domain, and publication or retrieval date when available
- `confidence`, such as `high` or a numeric score mapped to UI copy
- `outdatednessType`, such as `event_status`, `research_data`, or `version_sensitive`

The UI should not show findings below the high-confidence threshold in v1.

## UI Behavior

The extension should stay subtle:

- The toolbar/popup shows current status.
- A small in-page toast/banner appears near the YouTube player only for high-confidence findings.
- Clicking the toast opens a side panel with current-session findings.
- The side panel shows original claim, updated answer, newer source links, confidence, and supersession explanation.
- The user can dismiss a finding.
- The user can pause scanning for the current video.
- There is no saved history page in v1.

## Privacy And Data Handling

Because the prototype is cloud-assisted, transcript chunks are sent to the backend. To keep the trust posture reasonable:

- Do not store full transcripts persistently.
- Keep only minimal request metadata needed for debugging, quotas, and demo stability.
- Store current-video findings locally in the extension session/storage.
- Make sign-in state explicit.
- Make it clear in UI/onboarding that YouTube transcript chunks are sent to the backend for analysis.

## Error Handling And Limits

- If captions/transcript are unavailable, show "No transcript available" and do not scan.
- If the user is signed out, prompt Google sign-in before scanning.
- If the backend or provider fails, show a quiet "scan unavailable" state and allow retry.
- If confidence is below threshold, show nothing.
- If quota/rate limits are reached, show a "demo limit reached" message.
- If the video changes, reset current findings and begin a new scan session.
- Backend rejects unauthenticated requests.
- Backend caps transcript chunk size.
- Backend enforces per-user demo quotas.

## Testing Scope

Prototype testing should focus on the riskiest behavior:

- Unit tests for transcript chunking.
- Unit tests for finding schema validation.
- Backend tests for auth-required requests.
- Backend tests for chunk-size validation.
- Backend tests for quota enforcement.
- Backend tests for provider error handling.
- Mocked AI/search provider tests to avoid spending API credits.
- Manual Chrome testing on a small fixture set:
  - A video with captions and intentionally outdated claims.
  - A video with captions but no expected findings.
  - A video without captions.
  - Sign-in path.
  - Quota path.

Full automated YouTube end-to-end testing is out of scope for v1 because it is brittle for a hackathon/demo prototype.

## Open Implementation Choices

These are implementation choices, not product-design blockers:

- Backend framework: TypeScript/Node is recommended to keep extension and server code in one language, but FastAPI is also viable.
- Search-grounded AI provider: choose based on available API access, source citation quality, latency, and cost.
- Transcript extraction method: start with YouTube page/caption data available to the extension; add fallback strategies only if needed during implementation.

## Success Criteria

The prototype is successful when:

- A user can install/load the extension locally.
- A user can sign in with Google.
- Opening a YouTube video with captions starts scanning automatically.
- The extension continues analyzing as playback progresses.
- A known outdated claim produces a high-confidence toast/banner.
- The side panel shows the claim, updated answer, 2-3 newer source links, confidence, and supersession explanation.
- Videos without transcripts or without strong findings fail quietly and understandably.
