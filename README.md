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

## Demo Notes

- Mock mode returns a finding when a transcript chunk includes "old endpoint" or "outdated demo claim".
- The prototype does not persist full transcripts.
- Findings are stored only for the current video session.
