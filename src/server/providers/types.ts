import type { AnalyzeChunkRequest, Finding } from "../../shared";

export interface EvidenceProvider {
  analyzeChunk(request: AnalyzeChunkRequest): Promise<Finding[]>;
}
