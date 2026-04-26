# YouTube Outdatedness Checker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a hackathon Chrome extension prototype that signs a user in, monitors YouTube transcripts, sends transcript chunks to a lightweight backend, and shows high-confidence outdatedness findings with newer cited sources.

**Architecture:** A single TypeScript repository contains shared schemas, an Express backend, and a Chrome Manifest V3 extension. The extension extracts YouTube caption tracks, chunks transcript text, and sends chunks to the backend; the backend enforces auth/quota and calls a mockable evidence provider, with an OpenAI Responses API implementation for search-grounded analysis.

**Tech Stack:** TypeScript, Node 20+, Express, Zod, Vitest, Supertest, Vite, Chrome Manifest V3, Chrome Identity API, Chrome Side Panel API, OpenAI Responses API with `web_search`.

---

## Reference Docs

- Design spec: `docs/superpowers/specs/2026-04-25-youtube-outdatedness-checker-design.md`
- OpenAI web search tool: https://platform.openai.com/docs/guides/tools-web-search
- OpenAI structured outputs: https://platform.openai.com/docs/guides/structured-outputs
- Chrome Identity API: https://developer.chrome.com/docs/extensions/reference/api/identity
- Chrome Side Panel API: https://developer.chrome.com/docs/extensions/reference/sidePanel
- Chrome content scripts: https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts

## File Structure

Create a compact repo with these boundaries:

- `src/shared/`: pure TypeScript domain types, Zod schemas, transcript chunking, and message contracts shared by server and extension.
- `src/server/`: Express app, auth verifier, quota store, analysis route, evidence provider interface, mock provider, OpenAI provider, and server entrypoint.
- `src/extension/`: Chrome MV3 manifest, service worker, YouTube content script, page bridge, popup, side panel, UI helpers, and extension-specific API/auth adapters.
- `tests/shared/`: unit tests for chunking and schemas.
- `tests/server/`: backend route, quota, and provider tests.
- `tests/extension/`: DOM and Chrome API adapter tests for transcript extraction and UI behavior.
- `docs/manual-test-plan.md`: fixture videos and manual demo checklist.

Do not add a database for this prototype. Use an in-memory quota store and no persistent transcript storage.

---

### Task 1: Repository Tooling Baseline

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.env.example`
- Create: `src/shared/index.ts`
- Create: `src/server/index.ts`
- Create: `src/extension/vite.config.ts`
- Create: `src/extension/public/manifest.json`
- Create: `src/extension/popup.html`
- Create: `src/extension/sidepanel.html`
- Create: `src/extension/serviceWorker.ts`
- Create: `src/extension/contentScript.ts`
- Create: `src/extension/pageBridge.ts`
- Create: `src/extension/popup.ts`
- Create: `src/extension/sidepanel.ts`
- Create: `src/extension/toast.ts`

- [ ] **Step 1: Create the root package**

Create `package.json`:

```json
{
  "name": "kasli-fact-checker",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev:server": "tsx watch src/server/index.ts",
    "build": "npm run build:server && npm run build:extension",
    "build:server": "tsup src/server/index.ts --format esm --platform node --out-dir dist/server",
    "build:extension": "vite build --config src/extension/vite.config.ts",
    "test": "vitest run --passWithNoTests",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.5.0",
    "express": "^5.1.0",
    "openai": "^5.0.0",
    "zod": "^3.25.0"
  },
  "devDependencies": {
    "@types/chrome": "^0.0.326",
    "@types/cors": "^2.8.17",
    "@types/express": "^5.0.1",
    "@types/node": "^22.15.0",
    "@types/supertest": "^6.0.3",
    "jsdom": "^26.1.0",
    "supertest": "^7.1.0",
    "tsx": "^4.19.4",
    "tsup": "^8.4.0",
    "typescript": "^5.8.3",
    "vite": "^6.3.0",
    "vitest": "^3.1.0"
  }
}
```

- [ ] **Step 2: Create TypeScript config**

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"],
    "types": ["node", "chrome"],
    "strict": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "outDir": "dist/types"
  },
  "include": ["src", "tests", "vitest.config.ts"]
}
```

- [ ] **Step 3: Create Vitest config**

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    environmentMatchGlobs: [["tests/extension/**", "jsdom"]],
    coverage: {
      reporter: ["text", "html"]
    }
  }
});
```

- [ ] **Step 4: Create environment template**

Create `.env.example`:

```bash
PORT=8787
EXTENSION_ORIGIN=chrome-extension://replace-with-unpacked-extension-id
GOOGLE_OAUTH_CLIENT_ID=replace-with-google-oauth-client-id.apps.googleusercontent.com
OPENAI_API_KEY=replace-with-openai-api-key
OPENAI_MODEL=gpt-5
AI_PROVIDER=mock
DEMO_DAILY_SCAN_LIMIT=50
```

- [ ] **Step 5: Create empty entrypoint stubs**

Create `src/shared/index.ts`:

```ts
export {};
```

Create `src/server/index.ts`:

```ts
console.log("Server entrypoint will be wired in Task 4.");
```

Create `src/extension/serviceWorker.ts`:

```ts
export {};
```

Create `src/extension/contentScript.ts`:

```ts
export {};
```

Create `src/extension/pageBridge.ts`:

```ts
export {};
```

Create `src/extension/popup.ts`:

```ts
export function renderPopup(_root: HTMLElement, _state: unknown): void {}
```

Create `src/extension/sidepanel.ts`:

```ts
export function renderFindingsPanel(_root: HTMLElement, _state: unknown): void {}
```

Create `src/extension/toast.ts`:

```ts
export function showFindingToast(_finding: unknown, _options: unknown = {}): void {}
```

- [ ] **Step 6: Create extension build config and shell pages**

Create `src/extension/vite.config.ts`:

```ts
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const extensionRoot = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: extensionRoot,
  publicDir: "public",
  build: {
    outDir: "../../dist/extension",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        serviceWorker: resolve(extensionRoot, "serviceWorker.ts"),
        contentScript: resolve(extensionRoot, "contentScript.ts"),
        pageBridge: resolve(extensionRoot, "pageBridge.ts"),
        popup: resolve(extensionRoot, "popup.html"),
        sidepanel: resolve(extensionRoot, "sidepanel.html")
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]"
      }
    }
  }
});
```

Create `src/extension/public/manifest.json`:

```json
{
  "manifest_version": 3,
  "name": "Kasli Outdatedness Checker",
  "description": "Flags high-confidence outdated claims while watching YouTube.",
  "version": "0.1.0",
  "minimum_chrome_version": "116",
  "permissions": ["identity", "storage", "sidePanel", "tabs"],
  "host_permissions": ["https://www.youtube.com/*", "https://www.googleapis.com/*", "http://localhost:8787/*"],
  "oauth2": {
    "client_id": "replace-with-google-oauth-client-id.apps.googleusercontent.com",
    "scopes": ["openid", "email", "profile"]
  },
  "background": {
    "service_worker": "serviceWorker.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["https://www.youtube.com/watch*"],
      "js": ["contentScript.js"],
      "run_at": "document_idle"
    }
  ],
  "web_accessible_resources": [
    {
      "resources": ["pageBridge.js"],
      "matches": ["https://www.youtube.com/*"]
    }
  ],
  "action": {
    "default_title": "Kasli",
    "default_popup": "popup.html"
  },
  "side_panel": {
    "default_path": "sidepanel.html"
  }
}
```

Create `src/extension/popup.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Kasli</title>
  </head>
  <body>
    <main id="app"></main>
    <script type="module" src="./popup.ts"></script>
  </body>
</html>
```

Create `src/extension/sidepanel.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Kasli Findings</title>
  </head>
  <body>
    <main id="app"></main>
    <script type="module" src="./sidepanel.ts"></script>
  </body>
</html>
```

- [ ] **Step 7: Install dependencies**

Run:

```bash
npm install
```

Expected: dependencies install and `package-lock.json` is created.

- [ ] **Step 8: Run baseline checks**

Run:

```bash
npm run typecheck
npm run test
```

Expected: typecheck passes; tests pass with no test files or an empty suite warning accepted by Vitest.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts .env.example src
git commit -m "chore: set up TypeScript extension backend workspace"
```

---

### Task 2: Shared Schemas And Transcript Chunking

**Files:**
- Create: `src/shared/types.ts`
- Create: `src/shared/transcript.ts`
- Modify: `src/shared/index.ts`
- Create: `tests/shared/transcript.test.ts`
- Create: `tests/shared/types.test.ts`

- [ ] **Step 1: Write failing transcript chunking tests**

Create `tests/shared/transcript.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { chunkTranscript } from "../../src/shared/transcript";
import type { TranscriptSegment } from "../../src/shared/types";

describe("chunkTranscript", () => {
  it("groups timestamped transcript segments into bounded chunks", () => {
    const segments: TranscriptSegment[] = [
      { text: "In 2020 the tool was called Alpha.", startMs: 0, endMs: 10_000 },
      { text: "It was renamed in 2024.", startMs: 10_000, endMs: 25_000 },
      { text: "This later sentence starts a new minute.", startMs: 75_000, endMs: 90_000 }
    ];

    const chunks = chunkTranscript(segments, { targetChunkMs: 60_000, maxChars: 500 });

    expect(chunks).toEqual([
      {
        chunkId: "0-25000",
        text: "In 2020 the tool was called Alpha.\nIt was renamed in 2024.",
        startMs: 0,
        endMs: 25_000
      },
      {
        chunkId: "75000-90000",
        text: "This later sentence starts a new minute.",
        startMs: 75_000,
        endMs: 90_000
      }
    ]);
  });

  it("drops blank segments and preserves useful text", () => {
    const segments: TranscriptSegment[] = [
      { text: "   ", startMs: 0, endMs: 1_000 },
      { text: "The policy changed last year.", startMs: 1_000, endMs: 5_000 }
    ];

    expect(chunkTranscript(segments)).toHaveLength(1);
    expect(chunkTranscript(segments)[0]?.text).toBe("The policy changed last year.");
  });
});
```

- [ ] **Step 2: Write failing schema tests**

Create `tests/shared/types.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  AnalyzeChunkRequestSchema,
  FindingSchema,
  TranscriptSegmentSchema
} from "../../src/shared/types";

describe("shared schemas", () => {
  it("validates transcript segment timing", () => {
    expect(() =>
      TranscriptSegmentSchema.parse({ text: "valid", startMs: 500, endMs: 400 })
    ).toThrow();
  });

  it("accepts a valid high-confidence finding", () => {
    const parsed = FindingSchema.parse({
      videoId: "abc123",
      timestampStart: 10,
      timestampEnd: 20,
      originalClaim: "The API uses the old endpoint.",
      updatedAnswer: "The current API uses the Responses endpoint.",
      supersessionExplanation: "The newer docs replace the old endpoint guidance.",
      sources: [
        {
          title: "API docs",
          url: "https://example.com/docs",
          publisher: "Example",
          publishedAt: "2026-01-15"
        },
        {
          title: "Migration guide",
          url: "https://example.com/migrate",
          publisher: "Example",
          retrievedAt: "2026-04-25"
        }
      ],
      confidence: "high",
      outdatednessType: "version_sensitive"
    });

    expect(parsed.sources).toHaveLength(2);
  });

  it("rejects oversized transcript chunk requests", () => {
    expect(() =>
      AnalyzeChunkRequestSchema.parse({
        videoId: "abc123",
        videoTitle: "Demo",
        channelName: "Channel",
        chunk: {
          chunkId: "0-1",
          startMs: 0,
          endMs: 1,
          text: "x".repeat(6001)
        }
      })
    ).toThrow();
  });
});
```

- [ ] **Step 3: Run tests to verify failure**

Run:

```bash
npm run test -- tests/shared/transcript.test.ts tests/shared/types.test.ts
```

Expected: FAIL because `src/shared/types.ts` and `src/shared/transcript.ts` do not exist.

- [ ] **Step 4: Implement shared types**

Create `src/shared/types.ts`:

```ts
import { z } from "zod";

export const TranscriptSegmentSchema = z
  .object({
    text: z.string().min(1),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive()
  })
  .refine((value) => value.endMs > value.startMs, {
    message: "endMs must be greater than startMs",
    path: ["endMs"]
  });

export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const TranscriptChunkSchema = z
  .object({
    chunkId: z.string().min(1),
    text: z.string().min(1).max(6000),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive()
  })
  .refine((value) => value.endMs > value.startMs, {
    message: "endMs must be greater than startMs",
    path: ["endMs"]
  });

export type TranscriptChunk = z.infer<typeof TranscriptChunkSchema>;

export const EvidenceSourceSchema = z
  .object({
    title: z.string().min(1),
    url: z.string().url(),
    publisher: z.string().min(1),
    publishedAt: z.string().optional(),
    retrievedAt: z.string().optional()
  })
  .refine((value) => Boolean(value.publishedAt || value.retrievedAt), {
    message: "source must include publishedAt or retrievedAt"
  });

export type EvidenceSource = z.infer<typeof EvidenceSourceSchema>;

export const OutdatednessTypeSchema = z.enum([
  "event_status",
  "research_data",
  "version_sensitive"
]);

export type OutdatednessType = z.infer<typeof OutdatednessTypeSchema>;

export const FindingSchema = z.object({
  videoId: z.string().min(1),
  timestampStart: z.number().nonnegative(),
  timestampEnd: z.number().positive(),
  originalClaim: z.string().min(1),
  updatedAnswer: z.string().min(1),
  supersessionExplanation: z.string().min(1),
  sources: z.array(EvidenceSourceSchema).min(2).max(3),
  confidence: z.enum(["high"]),
  outdatednessType: OutdatednessTypeSchema
});

export type Finding = z.infer<typeof FindingSchema>;

export const AnalyzeChunkRequestSchema = z.object({
  videoId: z.string().min(1),
  videoTitle: z.string().min(1).optional(),
  channelName: z.string().min(1).optional(),
  chunk: TranscriptChunkSchema
});

export type AnalyzeChunkRequest = z.infer<typeof AnalyzeChunkRequestSchema>;

export const AnalyzeChunkResponseSchema = z.object({
  findings: z.array(FindingSchema)
});

export type AnalyzeChunkResponse = z.infer<typeof AnalyzeChunkResponseSchema>;

export type ScanStatus =
  | "signed_out"
  | "scanning"
  | "no_findings"
  | "findings_available"
  | "paused"
  | "scan_unavailable"
  | "quota_reached"
  | "no_transcript";
```

- [ ] **Step 5: Implement transcript chunking**

Create `src/shared/transcript.ts`:

```ts
import type { TranscriptChunk, TranscriptSegment } from "./types";

export interface ChunkTranscriptOptions {
  targetChunkMs?: number;
  maxChars?: number;
}

const DEFAULT_TARGET_CHUNK_MS = 60_000;
const DEFAULT_MAX_CHARS = 4_000;

export function chunkTranscript(
  segments: TranscriptSegment[],
  options: ChunkTranscriptOptions = {}
): TranscriptChunk[] {
  const targetChunkMs = options.targetChunkMs ?? DEFAULT_TARGET_CHUNK_MS;
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const cleanSegments = segments
    .map((segment) => ({ ...segment, text: normalizeTranscriptText(segment.text) }))
    .filter((segment) => segment.text.length > 0)
    .sort((a, b) => a.startMs - b.startMs);

  const chunks: TranscriptChunk[] = [];
  let active: TranscriptSegment[] = [];

  for (const segment of cleanSegments) {
    if (active.length === 0) {
      active.push(segment);
      continue;
    }

    const start = active[0]?.startMs ?? segment.startMs;
    const currentText = active.map((item) => item.text).join("\n");
    const nextText = `${currentText}\n${segment.text}`;
    const exceedsTime = segment.endMs - start > targetChunkMs;
    const exceedsChars = nextText.length > maxChars;

    if (exceedsTime || exceedsChars) {
      chunks.push(toChunk(active));
      active = [segment];
    } else {
      active.push(segment);
    }
  }

  if (active.length > 0) {
    chunks.push(toChunk(active));
  }

  return chunks;
}

export function normalizeTranscriptText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function toChunk(segments: TranscriptSegment[]): TranscriptChunk {
  const first = segments[0];
  const last = segments[segments.length - 1];

  if (!first || !last) {
    throw new Error("Cannot create a transcript chunk from an empty segment list.");
  }

  return {
    chunkId: `${first.startMs}-${last.endMs}`,
    text: segments.map((segment) => segment.text).join("\n"),
    startMs: first.startMs,
    endMs: last.endMs
  };
}
```

- [ ] **Step 6: Export shared modules**

Replace `src/shared/index.ts` with:

```ts
export * from "./types";
export * from "./transcript";
```

- [ ] **Step 7: Run tests and typecheck**

Run:

```bash
npm run test -- tests/shared/transcript.test.ts tests/shared/types.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/shared tests/shared
git commit -m "feat: add shared finding schemas and transcript chunking"
```

---

### Task 3: Backend Route With Auth, Quota, And Mock Provider

**Files:**
- Create: `src/server/auth.ts`
- Create: `src/server/quotaStore.ts`
- Create: `src/server/providers/types.ts`
- Create: `src/server/providers/mockProvider.ts`
- Create: `src/server/app.ts`
- Modify: `src/server/index.ts`
- Create: `tests/server/app.test.ts`

- [ ] **Step 1: Write failing backend route tests**

Create `tests/server/app.test.ts`:

```ts
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/server/app";
import { MemoryQuotaStore } from "../../src/server/quotaStore";
import type { EvidenceProvider } from "../../src/server/providers/types";

const highConfidenceProvider: EvidenceProvider = {
  async analyzeChunk(requestBody) {
    return [
      {
        videoId: requestBody.videoId,
        timestampStart: requestBody.chunk.startMs / 1000,
        timestampEnd: requestBody.chunk.endMs / 1000,
        originalClaim: "This API only supports the old endpoint.",
        updatedAnswer: "The current API supports the Responses endpoint.",
        supersessionExplanation: "The cited current docs supersede the older endpoint guidance.",
        sources: [
          {
            title: "Current API docs",
            url: "https://example.com/current",
            publisher: "Example Docs",
            publishedAt: "2026-01-15"
          },
          {
            title: "Migration guide",
            url: "https://example.com/migration",
            publisher: "Example Docs",
            retrievedAt: "2026-04-25"
          }
        ],
        confidence: "high",
        outdatednessType: "version_sensitive"
      }
    ];
  }
};

const validBody = {
  videoId: "abc123",
  videoTitle: "Demo video",
  channelName: "Demo channel",
  chunk: {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This API only supports the old endpoint."
  }
};

describe("POST /api/analyze-chunk", () => {
  it("requires a bearer token", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(10),
      evidenceProvider: highConfidenceProvider
    });

    const response = await request(app).post("/api/analyze-chunk").send(validBody);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe("missing_bearer_token");
  });

  it("returns high-confidence findings for an authenticated request", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(10),
      evidenceProvider: highConfidenceProvider
    });

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    expect(response.status).toBe(200);
    expect(response.body.findings).toHaveLength(1);
    expect(response.body.findings[0].confidence).toBe("high");
  });

  it("rejects invalid chunk payloads", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(10),
      evidenceProvider: highConfidenceProvider
    });

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send({ ...validBody, chunk: { ...validBody.chunk, text: "x".repeat(6001) } });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("invalid_request");
  });

  it("enforces per-user quota", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(1),
      evidenceProvider: highConfidenceProvider
    });

    await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    expect(response.status).toBe(429);
    expect(response.body.error).toBe("quota_reached");
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- tests/server/app.test.ts
```

Expected: FAIL because `src/server/app.ts` and related server modules do not exist.

- [ ] **Step 3: Implement auth verifier**

Create `src/server/auth.ts`:

```ts
export interface AuthenticatedUser {
  id: string;
  email?: string;
}

export type AuthVerifier = (accessToken: string) => Promise<AuthenticatedUser>;

export function readBearerToken(header: string | undefined): string | null {
  if (!header?.startsWith("Bearer ")) {
    return null;
  }

  const token = header.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

export async function verifyGoogleAccessToken(accessToken: string): Promise<AuthenticatedUser> {
  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error("Google token verification failed.");
  }

  const body = (await response.json()) as { sub?: string; email?: string };

  if (!body.sub) {
    throw new Error("Google userinfo response did not include sub.");
  }

  return {
    id: body.sub,
    ...(body.email ? { email: body.email } : {})
  };
}
```

- [ ] **Step 4: Implement in-memory quota store**

Create `src/server/quotaStore.ts`:

```ts
export interface QuotaStore {
  consume(userId: string): Promise<boolean>;
  getRemaining(userId: string): Promise<number>;
}

interface UsageBucket {
  day: string;
  count: number;
}

export class MemoryQuotaStore implements QuotaStore {
  private readonly usage = new Map<string, UsageBucket>();

  constructor(private readonly dailyLimit: number) {}

  async consume(userId: string): Promise<boolean> {
    const bucket = this.getBucket(userId);

    if (bucket.count >= this.dailyLimit) {
      return false;
    }

    bucket.count += 1;
    this.usage.set(userId, bucket);
    return true;
  }

  async getRemaining(userId: string): Promise<number> {
    const bucket = this.getBucket(userId);
    return Math.max(0, this.dailyLimit - bucket.count);
  }

  private getBucket(userId: string): UsageBucket {
    const today = new Date().toISOString().slice(0, 10);
    const existing = this.usage.get(userId);

    if (existing?.day === today) {
      return existing;
    }

    return { day: today, count: 0 };
  }
}
```

- [ ] **Step 5: Implement provider interface and mock provider**

Create `src/server/providers/types.ts`:

```ts
import type { AnalyzeChunkRequest, Finding } from "../../shared";

export interface EvidenceProvider {
  analyzeChunk(request: AnalyzeChunkRequest): Promise<Finding[]>;
}
```

Create `src/server/providers/mockProvider.ts`:

```ts
import type { AnalyzeChunkRequest, Finding } from "../../shared";
import type { EvidenceProvider } from "./types";

export class MockEvidenceProvider implements EvidenceProvider {
  async analyzeChunk(request: AnalyzeChunkRequest): Promise<Finding[]> {
    const lower = request.chunk.text.toLowerCase();

    if (!lower.includes("old endpoint") && !lower.includes("outdated demo claim")) {
      return [];
    }

    return [
      {
        videoId: request.videoId,
        timestampStart: request.chunk.startMs / 1000,
        timestampEnd: request.chunk.endMs / 1000,
        originalClaim: "The API only supports the old endpoint.",
        updatedAnswer: "The current API supports the Responses endpoint.",
        supersessionExplanation:
          "Current documentation supersedes the older endpoint guidance and shows the newer Responses API path.",
        sources: [
          {
            title: "OpenAI Responses API reference",
            url: "https://platform.openai.com/docs/api-reference/responses",
            publisher: "OpenAI",
            retrievedAt: new Date().toISOString().slice(0, 10)
          },
          {
            title: "OpenAI migration guide",
            url: "https://platform.openai.com/docs/guides/migrate-to-responses",
            publisher: "OpenAI",
            retrievedAt: new Date().toISOString().slice(0, 10)
          }
        ],
        confidence: "high",
        outdatednessType: "version_sensitive"
      }
    ];
  }
}
```

- [ ] **Step 6: Implement Express app**

Create `src/server/app.ts`:

```ts
import cors from "cors";
import express from "express";
import { AnalyzeChunkRequestSchema, AnalyzeChunkResponseSchema } from "../shared";
import type { AuthVerifier } from "./auth";
import { readBearerToken } from "./auth";
import type { QuotaStore } from "./quotaStore";
import type { EvidenceProvider } from "./providers/types";

export interface CreateAppOptions {
  authVerifier: AuthVerifier;
  quotaStore: QuotaStore;
  evidenceProvider: EvidenceProvider;
  extensionOrigin?: string;
}

export function createApp(options: CreateAppOptions) {
  const app = express();

  app.use(express.json({ limit: "32kb" }));
  app.use(
    cors({
      origin: options.extensionOrigin ?? true,
      methods: ["GET", "POST"],
      allowedHeaders: ["Content-Type", "Authorization"]
    })
  );

  app.get("/health", (_request, response) => {
    response.json({ ok: true });
  });

  app.post("/api/analyze-chunk", async (request, response) => {
    const token = readBearerToken(request.header("Authorization"));

    if (!token) {
      response.status(401).json({ error: "missing_bearer_token" });
      return;
    }

    let user;
    try {
      user = await options.authVerifier(token);
    } catch {
      response.status(401).json({ error: "invalid_bearer_token" });
      return;
    }

    const parsed = AnalyzeChunkRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "invalid_request", issues: parsed.error.issues });
      return;
    }

    const quotaAccepted = await options.quotaStore.consume(user.id);
    if (!quotaAccepted) {
      response.status(429).json({ error: "quota_reached" });
      return;
    }

    try {
      const findings = await options.evidenceProvider.analyzeChunk(parsed.data);
      const responseBody = AnalyzeChunkResponseSchema.parse({ findings });
      response.json(responseBody);
    } catch (error) {
      console.error(error);
      response.status(502).json({ error: "analysis_failed" });
    }
  });

  return app;
}
```

- [ ] **Step 7: Wire server entrypoint**

Replace `src/server/index.ts` with:

```ts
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
```

- [ ] **Step 8: Run tests and typecheck**

Run:

```bash
npm run test -- tests/server/app.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/server tests/server
git commit -m "feat: add authenticated analysis API with demo quota"
```

---

### Task 4: OpenAI Evidence Provider

**Files:**
- Create: `src/server/providers/openaiProvider.ts`
- Modify: `src/server/index.ts`
- Create: `tests/server/openaiProvider.test.ts`

- [ ] **Step 1: Write failing OpenAI provider tests**

Create `tests/server/openaiProvider.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { OpenAIEvidenceProvider } from "../../src/server/providers/openaiProvider";
import type { AnalyzeChunkRequest } from "../../src/shared";

const requestBody: AnalyzeChunkRequest = {
  videoId: "abc123",
  videoTitle: "Demo video",
  channelName: "Demo channel",
  chunk: {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This software only supports the old endpoint."
  }
};

describe("OpenAIEvidenceProvider", () => {
  it("passes transcript context to the Responses API and returns parsed findings", async () => {
    const parse = vi.fn().mockResolvedValue({
      output_parsed: {
        findings: [
          {
            videoId: "abc123",
            timestampStart: 0,
            timestampEnd: 30,
            originalClaim: "This software only supports the old endpoint.",
            updatedAnswer: "The software now supports the Responses endpoint.",
            supersessionExplanation: "Current docs supersede the old endpoint claim.",
            sources: [
              {
                title: "Current docs",
                url: "https://example.com/current",
                publisher: "Example",
                publishedAt: "2026-02-01"
              },
              {
                title: "Migration docs",
                url: "https://example.com/migrate",
                publisher: "Example",
                retrievedAt: "2026-04-25"
              }
            ],
            confidence: "high",
            outdatednessType: "version_sensitive"
          }
        ]
      }
    });

    const provider = new OpenAIEvidenceProvider({
      client: { responses: { parse } },
      model: "gpt-5"
    });

    const findings = await provider.analyzeChunk(requestBody);

    expect(findings).toHaveLength(1);
    expect(parse).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-5",
        tools: [{ type: "web_search" }]
      })
    );
  });

  it("filters non-high-confidence findings", async () => {
    const parse = vi.fn().mockResolvedValue({
      output_parsed: {
        findings: [
          {
            videoId: "abc123",
            timestampStart: 0,
            timestampEnd: 30,
            originalClaim: "Weak claim.",
            updatedAnswer: "Weak answer.",
            supersessionExplanation: "Weak explanation.",
            sources: [
              {
                title: "Source one",
                url: "https://example.com/one",
                publisher: "Example",
                retrievedAt: "2026-04-25"
              },
              {
                title: "Source two",
                url: "https://example.com/two",
                publisher: "Example",
                retrievedAt: "2026-04-25"
              }
            ],
            confidence: "medium",
            outdatednessType: "event_status"
          }
        ]
      }
    });

    const provider = new OpenAIEvidenceProvider({
      client: { responses: { parse } },
      model: "gpt-5"
    });

    await expect(provider.analyzeChunk(requestBody)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- tests/server/openaiProvider.test.ts
```

Expected: FAIL because `src/server/providers/openaiProvider.ts` does not exist.

- [ ] **Step 3: Implement OpenAI provider**

Create `src/server/providers/openaiProvider.ts`:

```ts
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { FindingSchema, type AnalyzeChunkRequest, type Finding } from "../../shared";
import type { EvidenceProvider } from "./types";

const ModelResultSchema = z.object({
  findings: z.array(FindingSchema)
});

interface ResponsesParseClient {
  responses: {
    parse(input: unknown): Promise<{ output_parsed: unknown }>;
  };
}

export interface OpenAIEvidenceProviderOptions {
  client?: ResponsesParseClient;
  model: string;
}

export class OpenAIEvidenceProvider implements EvidenceProvider {
  private readonly client: ResponsesParseClient;
  private readonly model: string;

  constructor(options: OpenAIEvidenceProviderOptions) {
    this.client = options.client ?? (new OpenAI() as ResponsesParseClient);
    this.model = options.model;
  }

  async analyzeChunk(request: AnalyzeChunkRequest): Promise<Finding[]> {
    const response = await this.client.responses.parse({
      model: this.model,
      tools: [{ type: "web_search" }],
      input: [
        {
          role: "system",
          content:
            "You detect claims in YouTube transcript chunks that are out of date. Return JSON only. Only include findings when newer evidence clearly supersedes the claim. Ignore opinions, jokes, vague commentary, and claims without a time-sensitive dimension. Every visible finding must have confidence high and 2 or 3 credible source links."
        },
        {
          role: "user",
          content: [
            `Video ID: ${request.videoId}`,
            `Video title: ${request.videoTitle ?? "unknown"}`,
            `Channel: ${request.channelName ?? "unknown"}`,
            `Chunk start ms: ${request.chunk.startMs}`,
            `Chunk end ms: ${request.chunk.endMs}`,
            "Transcript chunk:",
            request.chunk.text
          ].join("\n")
        }
      ],
      text: {
        format: zodTextFormat(ModelResultSchema, "outdatedness_findings")
      }
    });

    return ModelResultSchema.parse(response.output_parsed).findings;
  }
}
```

- [ ] **Step 4: Wire provider selection**

Replace `src/server/index.ts` with:

```ts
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
```

- [ ] **Step 5: Run provider and server tests**

Run:

```bash
npm run test -- tests/server/app.test.ts tests/server/openaiProvider.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/server tests/server
git commit -m "feat: add OpenAI search-grounded evidence provider"
```

---

### Task 5: Extension API Client, Auth Adapter, And Session Store

**Files:**
- Create: `src/extension/apiClient.ts`
- Create: `src/extension/auth.ts`
- Create: `src/extension/sessionStore.ts`
- Create: `src/extension/messages.ts`
- Create: `tests/extension/apiClient.test.ts`
- Create: `tests/extension/sessionStore.test.ts`

- [ ] **Step 1: Write failing API client tests**

Create `tests/extension/apiClient.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { analyzeChunk } from "../../src/extension/apiClient";
import type { AnalyzeChunkRequest } from "../../src/shared";

const body: AnalyzeChunkRequest = {
  videoId: "abc123",
  chunk: {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This is an outdated demo claim."
  }
};

describe("analyzeChunk", () => {
  it("sends an authenticated analysis request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ findings: [] })
    });

    const response = await analyzeChunk({
      apiBaseUrl: "http://localhost:8787",
      accessToken: "token",
      request: body,
      fetchImpl: fetchMock
    });

    expect(response.findings).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8787/api/analyze-chunk",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer token"
        }
      })
    );
  });

  it("maps quota failures to quota_reached", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: "quota_reached" })
    });

    await expect(
      analyzeChunk({
        apiBaseUrl: "http://localhost:8787",
        accessToken: "token",
        request: body,
        fetchImpl: fetchMock
      })
    ).rejects.toThrow("quota_reached");
  });
});
```

- [ ] **Step 2: Write failing session store tests**

Create `tests/extension/sessionStore.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { createMemorySessionStore } from "../../src/extension/sessionStore";

describe("memory session store", () => {
  it("stores and clears current video findings", async () => {
    const store = createMemorySessionStore();

    await store.setState({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    expect(await store.getState()).toEqual({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    await store.clearVideo("abc123");

    expect(await store.getState()).toEqual({
      status: "no_findings",
      findings: []
    });
  });
});
```

- [ ] **Step 3: Run tests to verify failure**

Run:

```bash
npm run test -- tests/extension/apiClient.test.ts tests/extension/sessionStore.test.ts
```

Expected: FAIL because extension modules do not exist.

- [ ] **Step 4: Implement extension message contracts**

Create `src/extension/messages.ts`:

```ts
import type { Finding, ScanStatus, TranscriptChunk } from "../shared";

export interface VideoMetadata {
  videoId: string;
  videoTitle?: string;
  channelName?: string;
}

export type ContentToWorkerMessage =
  | { type: "VIDEO_CHANGED"; payload: VideoMetadata }
  | { type: "TRANSCRIPT_CHUNKS"; payload: VideoMetadata & { chunks: TranscriptChunk[] } }
  | { type: "NO_TRANSCRIPT"; payload: { videoId: string } }
  | { type: "SIGN_IN" }
  | { type: "OPEN_FINDINGS_PANEL" }
  | { type: "PAUSE_VIDEO"; payload: { videoId: string } };

export type WorkerToContentMessage =
  | { type: "FINDINGS_UPDATED"; payload: { videoId: string; findings: Finding[] } }
  | { type: "SCAN_STATUS"; payload: { videoId?: string; status: ScanStatus } };

export interface ExtensionSessionState {
  status: ScanStatus;
  activeVideoId?: string;
  findings: Finding[];
}
```

- [ ] **Step 5: Implement API client**

Create `src/extension/apiClient.ts`:

```ts
import { AnalyzeChunkResponseSchema, type AnalyzeChunkRequest } from "../shared";

export interface AnalyzeChunkOptions {
  apiBaseUrl: string;
  accessToken: string;
  request: AnalyzeChunkRequest;
  fetchImpl?: typeof fetch;
}

export async function analyzeChunk(options: AnalyzeChunkOptions) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${options.apiBaseUrl}/api/analyze-chunk`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.accessToken}`
    },
    body: JSON.stringify(options.request)
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `analysis_request_failed_${response.status}`);
  }

  return AnalyzeChunkResponseSchema.parse(await response.json());
}
```

- [ ] **Step 6: Implement auth adapter**

Create `src/extension/auth.ts`:

```ts
export async function getGoogleAccessToken(interactive: boolean): Promise<string | null> {
  const result = await chrome.identity.getAuthToken({ interactive });
  return result.token ?? null;
}

export async function clearGoogleAccessToken(token: string): Promise<void> {
  await chrome.identity.removeCachedAuthToken({ token });
}
```

- [ ] **Step 7: Implement session store**

Create `src/extension/sessionStore.ts`:

```ts
import type { ExtensionSessionState } from "./messages";

const STORAGE_KEY = "kasliSession";

export interface SessionStore {
  getState(): Promise<ExtensionSessionState>;
  setState(state: ExtensionSessionState): Promise<void>;
  clearVideo(videoId: string): Promise<void>;
}

const initialState: ExtensionSessionState = {
  status: "no_findings",
  findings: []
};

export function createChromeSessionStore(): SessionStore {
  return {
    async getState() {
      const result = await chrome.storage.session.get(STORAGE_KEY);
      return (result[STORAGE_KEY] as ExtensionSessionState | undefined) ?? initialState;
    },
    async setState(state) {
      await chrome.storage.session.set({ [STORAGE_KEY]: state });
    },
    async clearVideo(videoId) {
      const state = await this.getState();
      if (state.activeVideoId === videoId) {
        await this.setState(initialState);
      }
    }
  };
}

export function createMemorySessionStore(seed: ExtensionSessionState = initialState): SessionStore {
  let state = seed;

  return {
    async getState() {
      return state;
    },
    async setState(nextState) {
      state = nextState;
    },
    async clearVideo(videoId) {
      if (state.activeVideoId === videoId) {
        state = initialState;
      }
    }
  };
}
```

- [ ] **Step 8: Run tests and typecheck**

Run:

```bash
npm run test -- tests/extension/apiClient.test.ts tests/extension/sessionStore.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/extension tests/extension
git commit -m "feat: add extension API auth and session adapters"
```

---

### Task 6: YouTube Transcript Extraction

**Files:**
- Modify: `src/extension/pageBridge.ts`
- Create: `src/extension/transcriptExtractor.ts`
- Modify: `src/extension/contentScript.ts`
- Create: `tests/extension/transcriptExtractor.test.ts`

- [ ] **Step 1: Write failing transcript extractor tests**

Create `tests/extension/transcriptExtractor.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import {
  chooseCaptionTrack,
  parseTimedTextXml,
  resolveVideoMetadata
} from "../../src/extension/transcriptExtractor";

describe("transcriptExtractor", () => {
  it("chooses an English caption track when available", () => {
    const track = chooseCaptionTrack([
      { baseUrl: "https://example.com/es", languageCode: "es", name: "Spanish" },
      { baseUrl: "https://example.com/en", languageCode: "en", name: "English" }
    ]);

    expect(track?.baseUrl).toBe("https://example.com/en");
  });

  it("parses YouTube timedtext XML into transcript segments", () => {
    const xml = `<transcript><text start="0" dur="2">Hello &amp; welcome</text><text start="2" dur="3">Current docs changed.</text></transcript>`;

    expect(parseTimedTextXml(xml)).toEqual([
      { text: "Hello & welcome", startMs: 0, endMs: 2000 },
      { text: "Current docs changed.", startMs: 2000, endMs: 5000 }
    ]);
  });

  it("resolves metadata from the current YouTube document", () => {
    document.body.innerHTML = `<h1><yt-formatted-string>Demo title</yt-formatted-string></h1><ytd-channel-name><a>Demo channel</a></ytd-channel-name>`;
    window.history.pushState({}, "", "https://www.youtube.com/watch?v=abc123");

    expect(resolveVideoMetadata(document, window.location.href)).toEqual({
      videoId: "abc123",
      videoTitle: "Demo title",
      channelName: "Demo channel"
    });
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- tests/extension/transcriptExtractor.test.ts
```

Expected: FAIL because `src/extension/transcriptExtractor.ts` does not exist.

- [ ] **Step 3: Implement page bridge**

Replace `src/extension/pageBridge.ts` with:

```ts
type WindowWithYouTube = Window & {
  ytInitialPlayerResponse?: unknown;
};

const response = (window as WindowWithYouTube).ytInitialPlayerResponse;

window.postMessage(
  {
    source: "kasli-page-bridge",
    type: "KASLI_PLAYER_RESPONSE",
    payload: response ?? null
  },
  window.location.origin
);
```

- [ ] **Step 4: Implement transcript extraction helpers**

Create `src/extension/transcriptExtractor.ts`:

```ts
import type { TranscriptSegment } from "../shared";

export interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  name?: string;
}

interface PlayerResponseLike {
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: CaptionTrack[];
    };
  };
}

export function chooseCaptionTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  return (
    tracks.find((track) => track.languageCode?.toLowerCase().startsWith("en")) ??
    tracks[0] ??
    null
  );
}

export function extractCaptionTracks(playerResponse: unknown): CaptionTrack[] {
  const typed = playerResponse as PlayerResponseLike | null;
  return typed?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
}

export async function fetchTranscriptSegments(
  track: CaptionTrack,
  fetchImpl: typeof fetch = fetch
): Promise<TranscriptSegment[]> {
  const response = await fetchImpl(track.baseUrl);

  if (!response.ok) {
    throw new Error(`caption_fetch_failed_${response.status}`);
  }

  return parseTimedTextXml(await response.text());
}

export function parseTimedTextXml(xml: string): TranscriptSegment[] {
  const document = new DOMParser().parseFromString(xml, "text/xml");

  return Array.from(document.querySelectorAll("text"))
    .map((node) => {
      const startSeconds = Number(node.getAttribute("start") ?? 0);
      const durationSeconds = Number(node.getAttribute("dur") ?? 0);
      const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";

      return {
        text,
        startMs: Math.round(startSeconds * 1000),
        endMs: Math.round((startSeconds + durationSeconds) * 1000)
      };
    })
    .filter((segment) => segment.text.length > 0 && segment.endMs > segment.startMs);
}

export function resolveVideoMetadata(doc: Document, href: string) {
  const url = new URL(href);
  const videoId = url.searchParams.get("v") ?? "";
  const title =
    doc.querySelector("h1 yt-formatted-string")?.textContent?.trim() ??
    doc.title.replace(" - YouTube", "").trim();
  const channelName =
    doc.querySelector("ytd-channel-name a")?.textContent?.trim() ??
    doc.querySelector("#owner #channel-name a")?.textContent?.trim();

  return {
    videoId,
    ...(title ? { videoTitle: title } : {}),
    ...(channelName ? { channelName } : {})
  };
}
```

- [ ] **Step 5: Implement content script orchestration**

Replace `src/extension/contentScript.ts` with:

```ts
import { chunkTranscript, type TranscriptChunk } from "../shared";
import type { VideoMetadata, WorkerToContentMessage } from "./messages";
import {
  chooseCaptionTrack,
  extractCaptionTracks,
  fetchTranscriptSegments,
  resolveVideoMetadata
} from "./transcriptExtractor";
import { showFindingToast } from "./toast";

let activeVideoId: string | null = null;
let activeMetadata: VideoMetadata | null = null;
let activeChunks: TranscriptChunk[] = [];
let sentChunkIds = new Set<string>();

const LOOKAHEAD_MS = 30_000;

async function requestPlayerResponse(): Promise<unknown> {
  return new Promise((resolve) => {
    const listener = (event: MessageEvent) => {
      if (event.source !== window || event.data?.source !== "kasli-page-bridge") {
        return;
      }

      if (event.data.type === "KASLI_PLAYER_RESPONSE") {
        window.removeEventListener("message", listener);
        resolve(event.data.payload);
      }
    };

    window.addEventListener("message", listener);

    const script = document.createElement("script");
    script.src = chrome.runtime.getURL("pageBridge.js");
    script.onload = () => script.remove();
    (document.head || document.documentElement).appendChild(script);
  });
}

async function scanCurrentVideo() {
  const metadata = resolveVideoMetadata(document, window.location.href);

  if (!metadata.videoId || metadata.videoId === activeVideoId) {
    return;
  }

  activeVideoId = metadata.videoId;
  activeMetadata = metadata;
  activeChunks = [];
  sentChunkIds = new Set();
  chrome.runtime.sendMessage({ type: "VIDEO_CHANGED", payload: metadata });

  const playerResponse = await requestPlayerResponse();
  const track = chooseCaptionTrack(extractCaptionTracks(playerResponse));

  if (!track) {
    chrome.runtime.sendMessage({
      type: "NO_TRANSCRIPT",
      payload: { videoId: metadata.videoId }
    });
    return;
  }

  const segments = await fetchTranscriptSegments(track);
  activeChunks = chunkTranscript(segments);
  emitChunksForPlayback();
}

function emitChunksForPlayback() {
  if (!activeMetadata || activeChunks.length === 0) {
    return;
  }

  const video = document.querySelector("video");
  const currentMs = Math.round((video?.currentTime ?? 0) * 1000);
  const readyChunks = activeChunks.filter(
    (chunk) => chunk.startMs <= currentMs + LOOKAHEAD_MS && !sentChunkIds.has(chunk.chunkId)
  );

  if (readyChunks.length === 0) {
    return;
  }

  for (const chunk of readyChunks) {
    sentChunkIds.add(chunk.chunkId);
  }

  chrome.runtime.sendMessage({
    type: "TRANSCRIPT_CHUNKS",
    payload: { ...activeMetadata, chunks: readyChunks }
  });
}

chrome.runtime.onMessage.addListener((message: WorkerToContentMessage) => {
  if (message.type === "FINDINGS_UPDATED" && message.payload.findings.length > 0) {
    const [firstFinding] = message.payload.findings;
    if (firstFinding) {
      showFindingToast(firstFinding);
    }
  }
});

setInterval(() => {
  void scanCurrentVideo().catch((error) => {
    console.error("Kasli scan failed", error);
  });
  emitChunksForPlayback();
}, 2_000);

void scanCurrentVideo();
```

- [ ] **Step 6: Run tests and build extension**

Run:

```bash
npm run test -- tests/extension/transcriptExtractor.test.ts
npm run build:extension
npm run typecheck
```

Expected: PASS and `dist/extension` includes `manifest.json`, `contentScript.js`, `serviceWorker.js`, and `pageBridge.js`. `serviceWorker.js` may still be a small stub until Task 7.

- [ ] **Step 7: Commit**

```bash
git add src/extension tests/extension
git commit -m "feat: extract YouTube caption transcripts"
```

---

### Task 7: Service Worker Scan Orchestration

**Files:**
- Create: `src/extension/config.ts`
- Modify: `src/extension/serviceWorker.ts`
- Create: `tests/extension/serviceWorkerLogic.test.ts`

- [ ] **Step 1: Write failing service worker logic tests**

Create `tests/extension/serviceWorkerLogic.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { createScanCoordinator } from "../../src/extension/serviceWorker";
import { createMemorySessionStore } from "../../src/extension/sessionStore";
import type { TranscriptChunk } from "../../src/shared";

const chunks: TranscriptChunk[] = [
  {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This API only supports the old endpoint."
  }
];

describe("createScanCoordinator", () => {
  it("sets scanning state and appends findings", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: async () => "token",
      analyzeChunk: async () => ({
        findings: [
          {
            videoId: "abc123",
            timestampStart: 0,
            timestampEnd: 30,
            originalClaim: "This API only supports the old endpoint.",
            updatedAnswer: "The current API supports the Responses endpoint.",
            supersessionExplanation: "Current docs supersede the older claim.",
            sources: [
              {
                title: "Current docs",
                url: "https://example.com/current",
                publisher: "Example",
                retrievedAt: "2026-04-25"
              },
              {
                title: "Migration docs",
                url: "https://example.com/migrate",
                publisher: "Example",
                retrievedAt: "2026-04-25"
              }
            ],
            confidence: "high",
            outdatednessType: "version_sensitive"
          }
        ]
      }),
      store,
      sendToTab
    });

    await coordinator.handleTranscriptChunks(7, {
      videoId: "abc123",
      videoTitle: "Demo",
      channelName: "Demo channel",
      chunks
    });

    expect((await store.getState()).status).toBe("findings_available");
    expect(sendToTab).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ type: "FINDINGS_UPDATED" })
    );
  });

  it("sets quota status when backend returns quota_reached", async () => {
    const store = createMemorySessionStore();

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: async () => "token",
      analyzeChunk: async () => {
        throw new Error("quota_reached");
      },
      store,
      sendToTab: vi.fn()
    });

    await coordinator.handleTranscriptChunks(7, {
      videoId: "abc123",
      chunks
    });

    expect((await store.getState()).status).toBe("quota_reached");
  });

  it("runs interactive sign-in when requested from the popup", async () => {
    const store = createMemorySessionStore();
    const getAccessToken = vi.fn().mockResolvedValue("token");

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken,
      analyzeChunk: async () => ({ findings: [] }),
      store,
      sendToTab: vi.fn()
    });

    await coordinator.handleSignIn();

    expect(getAccessToken).toHaveBeenCalledWith(true);
    expect((await store.getState()).status).toBe("no_findings");
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- tests/extension/serviceWorkerLogic.test.ts
```

Expected: FAIL because `createScanCoordinator` is not exported.

- [ ] **Step 3: Implement extension config**

Create `src/extension/config.ts`:

```ts
export const API_BASE_URL = "http://localhost:8787";
```

- [ ] **Step 4: Implement service worker coordinator**

Replace `src/extension/serviceWorker.ts` with:

```ts
import { analyzeChunk as defaultAnalyzeChunk } from "./apiClient";
import { getGoogleAccessToken } from "./auth";
import { API_BASE_URL } from "./config";
import type { ContentToWorkerMessage, ExtensionSessionState, WorkerToContentMessage } from "./messages";
import { createChromeSessionStore, type SessionStore } from "./sessionStore";
import type { AnalyzeChunkRequest, AnalyzeChunkResponse, Finding, TranscriptChunk } from "../shared";

interface TranscriptPayload {
  videoId: string;
  videoTitle?: string;
  channelName?: string;
  chunks: TranscriptChunk[];
}

interface ScanCoordinatorOptions {
  apiBaseUrl: string;
  getAccessToken: (interactive: boolean) => Promise<string | null>;
  analyzeChunk: (options: {
    apiBaseUrl: string;
    accessToken: string;
    request: AnalyzeChunkRequest;
  }) => Promise<AnalyzeChunkResponse>;
  store: SessionStore;
  sendToTab: (tabId: number, message: WorkerToContentMessage) => void;
}

export function createScanCoordinator(options: ScanCoordinatorOptions) {
  async function setState(state: ExtensionSessionState) {
    await options.store.setState(state);
  }

  return {
    async handleVideoChanged(payload: { videoId: string }) {
      await setState({
        status: "scanning",
        activeVideoId: payload.videoId,
        findings: []
      });
    },

    async handleNoTranscript(payload: { videoId: string }) {
      await setState({
        status: "no_transcript",
        activeVideoId: payload.videoId,
        findings: []
      });
    },

    async handleSignIn() {
      const token = await options.getAccessToken(true);
      await setState({
        status: token ? "no_findings" : "signed_out",
        findings: []
      });
    },

    async handleTranscriptChunks(tabId: number, payload: TranscriptPayload) {
      const accessToken = await options.getAccessToken(false);
      const current = await options.store.getState();
      const allFindings: Finding[] =
        current.activeVideoId === payload.videoId ? [...current.findings] : [];

      if (!accessToken) {
        await setState({
          status: "signed_out",
          activeVideoId: payload.videoId,
          findings: allFindings
        });
        return;
      }

      await setState({
        status: "scanning",
        activeVideoId: payload.videoId,
        findings: allFindings
      });

      for (const chunk of payload.chunks) {
        const request: AnalyzeChunkRequest = {
          videoId: payload.videoId,
          chunk,
          ...(payload.videoTitle ? { videoTitle: payload.videoTitle } : {}),
          ...(payload.channelName ? { channelName: payload.channelName } : {})
        };

        try {
          const result = await options.analyzeChunk({
            apiBaseUrl: options.apiBaseUrl,
            accessToken,
            request
          });

          allFindings.push(...result.findings);
        } catch (error) {
          const message = error instanceof Error ? error.message : "analysis_failed";
          await setState({
            status: message === "quota_reached" ? "quota_reached" : "scan_unavailable",
            activeVideoId: payload.videoId,
            findings: allFindings
          });
          return;
        }
      }

      await setState({
        status: allFindings.length > 0 ? "findings_available" : "no_findings",
        activeVideoId: payload.videoId,
        findings: allFindings
      });

      if (allFindings.length > 0) {
        options.sendToTab(tabId, {
          type: "FINDINGS_UPDATED",
          payload: { videoId: payload.videoId, findings: allFindings }
        });
      }
    },

    async pauseVideo(videoId: string) {
      const current = await options.store.getState();
      await setState({
        ...current,
        activeVideoId: videoId,
        status: "paused"
      });
    }
  };
}

export function registerServiceWorker() {
  const coordinator = createScanCoordinator({
    apiBaseUrl: API_BASE_URL,
    getAccessToken: getGoogleAccessToken,
    analyzeChunk: defaultAnalyzeChunk,
    store: createChromeSessionStore(),
    sendToTab(tabId, message) {
      chrome.tabs.sendMessage(tabId, message);
    }
  });

  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

  chrome.runtime.onMessage.addListener((message: ContentToWorkerMessage, sender) => {
    const tabId = sender.tab?.id;

    if (message.type === "VIDEO_CHANGED") {
      void coordinator.handleVideoChanged(message.payload);
      return;
    }

    if (message.type === "TRANSCRIPT_CHUNKS" && typeof tabId === "number") {
      void coordinator.handleTranscriptChunks(tabId, message.payload);
      return;
    }

    if (message.type === "NO_TRANSCRIPT") {
      void coordinator.handleNoTranscript(message.payload);
      return;
    }

    if (message.type === "SIGN_IN") {
      void coordinator.handleSignIn();
      return;
    }

    if (message.type === "PAUSE_VIDEO") {
      void coordinator.pauseVideo(message.payload.videoId);
      return;
    }

    if (message.type === "OPEN_FINDINGS_PANEL" && typeof tabId === "number") {
      void chrome.sidePanel.open({ tabId });
    }
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  registerServiceWorker();
}
```

- [ ] **Step 5: Run tests and build extension**

Run:

```bash
npm run test -- tests/extension/serviceWorkerLogic.test.ts
npm run build:extension
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/extension tests/extension
git commit -m "feat: orchestrate extension scan sessions"
```

---

### Task 8: Toast, Popup, And Side Panel UI

**Files:**
- Modify: `src/extension/toast.ts`
- Modify: `src/extension/popup.ts`
- Modify: `src/extension/sidepanel.ts`
- Create: `tests/extension/toast.test.ts`
- Create: `tests/extension/panelRender.test.ts`

- [ ] **Step 1: Write failing UI tests**

Create `tests/extension/toast.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { showFindingToast } from "../../src/extension/toast";
import type { Finding } from "../../src/shared";

const finding: Finding = {
  videoId: "abc123",
  timestampStart: 0,
  timestampEnd: 30,
  originalClaim: "Old claim.",
  updatedAnswer: "Updated answer.",
  supersessionExplanation: "Newer source supersedes it.",
  sources: [
    {
      title: "Source one",
      url: "https://example.com/one",
      publisher: "Example",
      retrievedAt: "2026-04-25"
    },
    {
      title: "Source two",
      url: "https://example.com/two",
      publisher: "Example",
      retrievedAt: "2026-04-25"
    }
  ],
  confidence: "high",
  outdatednessType: "event_status"
};

describe("showFindingToast", () => {
  it("renders a dismissible toast and sends panel open message on click", () => {
    const sendMessage = vi.fn();

    showFindingToast(finding, { sendMessage });

    const toast = document.querySelector("[data-kasli-toast]");
    expect(toast?.textContent).toContain("Updated info found");

    toast?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(sendMessage).toHaveBeenCalledWith({ type: "OPEN_FINDINGS_PANEL" });
  });
});
```

Create `tests/extension/panelRender.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { renderFindingsPanel } from "../../src/extension/sidepanel";

describe("renderFindingsPanel", () => {
  it("renders current-session findings with clickable sources", () => {
    const root = document.createElement("main");

    renderFindingsPanel(root, {
      status: "findings_available",
      activeVideoId: "abc123",
      findings: [
        {
          videoId: "abc123",
          timestampStart: 0,
          timestampEnd: 30,
          originalClaim: "Old claim.",
          updatedAnswer: "Updated answer.",
          supersessionExplanation: "Newer source supersedes it.",
          sources: [
            {
              title: "Source one",
              url: "https://example.com/one",
              publisher: "Example",
              retrievedAt: "2026-04-25"
            },
            {
              title: "Source two",
              url: "https://example.com/two",
              publisher: "Example",
              retrievedAt: "2026-04-25"
            }
          ],
          confidence: "high",
          outdatednessType: "event_status"
        }
      ]
    });

    expect(root.textContent).toContain("Old claim.");
    expect(root.querySelectorAll("a")).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- tests/extension/toast.test.ts tests/extension/panelRender.test.ts
```

Expected: FAIL because the UI modules do not render the tested UI behavior.

- [ ] **Step 3: Implement toast UI**

Replace `src/extension/toast.ts` with:

```ts
import type { Finding } from "../shared";

interface ToastOptions {
  sendMessage?: (message: unknown) => void;
}

export function showFindingToast(finding: Finding, options: ToastOptions = {}) {
  document.querySelector("[data-kasli-toast]")?.remove();

  const toast = document.createElement("button");
  toast.type = "button";
  toast.dataset.kasliToast = "true";
  toast.textContent = "Updated info found";
  toast.setAttribute("aria-label", `Updated information found: ${finding.originalClaim}`);
  toast.style.cssText = [
    "position:fixed",
    "right:24px",
    "bottom:96px",
    "z-index:2147483647",
    "border:1px solid #1f2937",
    "border-radius:8px",
    "background:#111827",
    "color:#ffffff",
    "padding:10px 12px",
    "font:13px system-ui,sans-serif",
    "box-shadow:0 8px 24px rgba(0,0,0,.22)",
    "cursor:pointer"
  ].join(";");

  toast.addEventListener("click", () => {
    const sendMessage = options.sendMessage ?? chrome.runtime.sendMessage;
    sendMessage({ type: "OPEN_FINDINGS_PANEL" });
  });

  document.body.appendChild(toast);
}
```

- [ ] **Step 4: Implement side panel renderer**

Replace `src/extension/sidepanel.ts` with:

```ts
import type { ExtensionSessionState } from "./messages";
import { createChromeSessionStore } from "./sessionStore";

export function renderFindingsPanel(root: HTMLElement, state: ExtensionSessionState) {
  root.innerHTML = "";
  root.style.cssText = "font:14px system-ui,sans-serif;padding:16px;color:#111827";

  const title = document.createElement("h1");
  title.textContent = "Current Video Findings";
  title.style.cssText = "font-size:18px;margin:0 0 12px";
  root.appendChild(title);

  if (state.findings.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = state.status === "scanning" ? "Scanning..." : "No high-confidence outdated claims found.";
    root.appendChild(empty);
    return;
  }

  for (const finding of state.findings) {
    const section = document.createElement("section");
    section.style.cssText = "border-top:1px solid #e5e7eb;padding:12px 0";

    const claim = document.createElement("p");
    claim.innerHTML = `<strong>Original claim:</strong> ${escapeHtml(finding.originalClaim)}`;
    section.appendChild(claim);

    const answer = document.createElement("p");
    answer.innerHTML = `<strong>Updated answer:</strong> ${escapeHtml(finding.updatedAnswer)}`;
    section.appendChild(answer);

    const explanation = document.createElement("p");
    explanation.textContent = finding.supersessionExplanation;
    section.appendChild(explanation);

    const list = document.createElement("ul");
    for (const source of finding.sources) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = source.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = `${source.title} - ${source.publisher}`;
      item.appendChild(link);
      list.appendChild(item);
    }
    section.appendChild(list);

    root.appendChild(section);
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

const root = document.getElementById("app");
if (root) {
  createChromeSessionStore()
    .getState()
    .then((state) => renderFindingsPanel(root, state))
    .catch((error) => {
      root.textContent = "Unable to load findings.";
      console.error(error);
    });
}
```

- [ ] **Step 5: Implement popup renderer**

Replace `src/extension/popup.ts` with:

```ts
import type { ExtensionSessionState } from "./messages";
import { createChromeSessionStore } from "./sessionStore";

export function renderPopup(root: HTMLElement, state: ExtensionSessionState) {
  root.innerHTML = "";
  root.style.cssText = "width:260px;font:14px system-ui,sans-serif;padding:12px;color:#111827";

  const title = document.createElement("h1");
  title.textContent = "Kasli";
  title.style.cssText = "font-size:18px;margin:0 0 8px";
  root.appendChild(title);

  const status = document.createElement("p");
  status.textContent = statusCopy(state);
  root.appendChild(status);

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = state.status === "signed_out" ? "Sign in" : "Open findings";
  button.style.cssText = "border:1px solid #d1d5db;border-radius:6px;background:#fff;padding:8px 10px;cursor:pointer";
  button.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: state.status === "signed_out" ? "SIGN_IN" : "OPEN_FINDINGS_PANEL" });
    window.close();
  });
  root.appendChild(button);
}

function statusCopy(state: ExtensionSessionState) {
  switch (state.status) {
    case "signed_out":
      return "Sign in required.";
    case "scanning":
      return "Scanning this video.";
    case "findings_available":
      return `${state.findings.length} finding${state.findings.length === 1 ? "" : "s"} available.`;
    case "quota_reached":
      return "Demo limit reached.";
    case "no_transcript":
      return "No transcript available.";
    case "scan_unavailable":
      return "Scan unavailable.";
    case "paused":
      return "Scanning paused.";
    case "no_findings":
      return "No high-confidence findings.";
  }
}

const root = document.getElementById("app");
if (root) {
  createChromeSessionStore()
    .getState()
    .then((state) => renderPopup(root, state))
    .catch((error) => {
      root.textContent = "Unable to load status.";
      console.error(error);
    });
}
```

- [ ] **Step 6: Run tests and build**

Run:

```bash
npm run test -- tests/extension/toast.test.ts tests/extension/panelRender.test.ts
npm run build
npm run typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/extension tests/extension
git commit -m "feat: add extension toast popup and findings panel"
```

---

### Task 9: Manual Demo Wiring And Documentation

**Files:**
- Modify: `README.md`
- Create: `docs/manual-test-plan.md`
- Modify: `.env.example`

- [ ] **Step 1: Create README with local run instructions**

Create `README.md`:

```md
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
```

- [ ] **Step 2: Create manual test plan**

Create `docs/manual-test-plan.md`:

```md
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
```

- [ ] **Step 3: Expand environment notes**

Replace `.env.example` with:

```bash
PORT=8787
EXTENSION_ORIGIN=chrome-extension://replace-with-unpacked-extension-id
GOOGLE_OAUTH_CLIENT_ID=replace-with-google-oauth-client-id.apps.googleusercontent.com
OPENAI_API_KEY=replace-with-openai-api-key
OPENAI_MODEL=gpt-5
AI_PROVIDER=mock
DEMO_DAILY_SCAN_LIMIT=50
```

- [ ] **Step 4: Run full verification**

Run:

```bash
npm run test
npm run typecheck
npm run build
```

Expected: all commands pass.

- [ ] **Step 5: Commit**

```bash
git add README.md docs/manual-test-plan.md .env.example
git commit -m "docs: add local demo instructions"
```

---

### Task 10: Final Prototype Verification

**Files:**
- Modify only files needed to fix verification failures.

- [ ] **Step 1: Run full automated checks**

Run:

```bash
npm run test
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 2: Start backend in mock mode**

Run:

```bash
AI_PROVIDER=mock npm run dev:server
```

Expected: backend logs `Kasli backend listening on http://localhost:8787`.

- [ ] **Step 3: Load extension manually**

Run:

```bash
npm run build:extension
```

Expected: `dist/extension` is loadable through `chrome://extensions`.

- [ ] **Step 4: Verify demo behavior in Chrome**

Manual expected result:

- YouTube video with captions starts scan state.
- A transcript chunk containing `old endpoint` or `outdated demo claim` produces the toast.
- Toast click opens the side panel.
- Side panel shows a finding with two source links.
- A no-caption video reports no transcript through the popup state.

- [ ] **Step 5: Commit fixes if any**

If verification required fixes:

```bash
git add .
git commit -m "fix: stabilize prototype verification"
```

If no fixes were needed, do not create an empty commit.
