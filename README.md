# Kasli Outdatedness Checker

Chrome extension prototype that monitors YouTube captions and shows high-confidence alerts when newer sources supersede a time-sensitive claim.

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy environment variables:

   ```bash
   cp .env.example .env
   ```

3. For a deterministic demo, leave `AI_PROVIDER=mock`. For search-grounded analysis, set `AI_PROVIDER=openai`, `OPENAI_API_KEY`, and `OPENAI_MODEL`.

   Mock mode avoids OpenAI calls, but it does not bypass Google sign-in. The backend still requires a valid Google bearer token for `/api/analyze-chunk`, and CORS requires `EXTENSION_ORIGIN` to match the unpacked extension ID.

4. Start the backend:

   ```bash
   npm run dev:server
   ```

5. Build the extension:

   ```bash
   npm run build:extension
   ```

6. Open Chrome extensions:

   ```text
   chrome://extensions
   ```

7. Enable Developer Mode, choose "Load unpacked", and select `dist/extension`.

8. Replace the OAuth client ID in `src/extension/public/manifest.json`, rebuild, and reload the extension before testing real Google sign-in.

## OAuth And Extension ID Checklist

- Build and load the extension once so Chrome assigns an unpacked extension ID.
- Copy the unpacked extension ID from `chrome://extensions`.
- Create or configure a Chrome extension OAuth client in Google Cloud for that extension ID.
- Replace `oauth2.client_id` in `src/extension/public/manifest.json`, then rebuild and reload the extension.
- Set `.env` to `EXTENSION_ORIGIN=chrome-extension://<actual-extension-id>`, then restart the backend.
- `GOOGLE_OAUTH_CLIENT_ID` in `.env.example` is a setup reminder only. The extension currently reads the OAuth client ID from `src/extension/public/manifest.json`; the env value is not wired into the extension build.

## Demo Notes

- Mock mode returns a finding when a transcript chunk includes "old endpoint" or "outdated demo claim".
- The backend does not persist transcripts; the extension may keep pending transcript chunks in Chrome session storage until sign-in replay or video state changes.
- Findings are stored only for the current video session.
- OpenAI or provider errors surface as "Scan unavailable".
