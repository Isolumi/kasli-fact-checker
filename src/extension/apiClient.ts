import { AnalyzeChunkResponseSchema, type AnalyzeChunkRequest } from "../shared";

export interface AnalyzeChunkOptions {
  apiBaseUrl: string;
  accessToken: string;
  request: AnalyzeChunkRequest;
  fetchImpl?: typeof fetch;
}

function getErrorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as { error?: unknown }).error;
    if (typeof error === "string") {
      return error;
    }
  }

  return `analysis_request_failed_${status}`;
}

export async function analyzeChunk(options: AnalyzeChunkOptions) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
  const response = await fetchImpl(`${apiBaseUrl}/api/analyze-chunk`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.accessToken}`
    },
    body: JSON.stringify(options.request)
  });

  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new Error(getErrorMessage(body, response.status));
  }

  return AnalyzeChunkResponseSchema.parse(await response.json());
}
