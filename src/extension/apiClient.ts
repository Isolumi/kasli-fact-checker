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
