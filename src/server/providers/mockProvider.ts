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
