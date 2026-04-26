import "dotenv/config";
import { createApp } from "./app";
import { verifyGoogleAccessToken } from "./auth";
import { MemoryQuotaStore } from "./quotaStore";
import { MockEvidenceProvider } from "./providers/mockProvider";
import { OpenAIEvidenceProvider } from "./providers/openaiProvider";
import type { EvidenceProvider } from "./providers/types";

const port = Number(process.env.PORT ?? 8787);
const dailyLimit = Number(process.env.DEMO_DAILY_SCAN_LIMIT ?? 50);
const providerName = process.env.AI_PROVIDER ?? "mock";

function createEvidenceProvider(): EvidenceProvider {
  if (providerName === "openai") {
    return new OpenAIEvidenceProvider({
      model: process.env.OPENAI_MODEL ?? "gpt-5"
    });
  }

  return new MockEvidenceProvider();
}

const app = createApp({
  authVerifier: verifyGoogleAccessToken,
  quotaStore: new MemoryQuotaStore(dailyLimit),
  evidenceProvider: createEvidenceProvider(),
  ...(process.env.EXTENSION_ORIGIN ? { extensionOrigin: process.env.EXTENSION_ORIGIN } : {})
});

app.listen(port, () => {
  console.log(`Kasli backend listening on http://localhost:${port}`);
});
