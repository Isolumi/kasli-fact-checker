import "dotenv/config";
import { createApp } from "./app";
import { verifyGoogleAccessToken } from "./auth";
import { MemoryQuotaStore } from "./quotaStore";
import { MockEvidenceProvider } from "./providers/mockProvider";

const port = Number(process.env.PORT ?? 8787);
const dailyLimit = Number(process.env.DEMO_DAILY_SCAN_LIMIT ?? 50);

const app = createApp({
  authVerifier: verifyGoogleAccessToken,
  quotaStore: new MemoryQuotaStore(dailyLimit),
  evidenceProvider: new MockEvidenceProvider(),
  ...(process.env.EXTENSION_ORIGIN ? { extensionOrigin: process.env.EXTENSION_ORIGIN } : {})
});

app.listen(port, () => {
  console.log(`Kasli backend listening on http://localhost:${port}`);
});
