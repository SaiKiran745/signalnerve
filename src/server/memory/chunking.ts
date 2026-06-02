import crypto from "node:crypto";
import type { MemoryChunk, SourceArtifact } from "@/types/company-brain";

const defaultChunkSize = 720;
const defaultOverlap = 120;

export function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.trim().split(/\s+/).filter(Boolean).length * 1.25));
}

export function chunkArtifact(
  artifact: SourceArtifact,
  options: { chunkSize?: number; overlap?: number } = {},
): MemoryChunk[] {
  const chunkSize = options.chunkSize ?? defaultChunkSize;
  const overlap = options.overlap ?? defaultOverlap;
  const normalizedBody = artifact.body.trim();

  if (!normalizedBody) {
    return [];
  }

  const chunks: MemoryChunk[] = [];
  let startOffset = 0;

  while (startOffset < normalizedBody.length) {
    const endOffset = Math.min(startOffset + chunkSize, normalizedBody.length);
    const content = normalizedBody.slice(startOffset, endOffset).trim();

    if (content) {
      chunks.push({
        id: stableChunkId(artifact.id, chunks.length),
        organizationId: artifact.organizationId,
        artifactId: artifact.id,
        sequence: chunks.length,
        content,
        tokenCount: estimateTokenCount(content),
        startOffset,
        endOffset,
        metadata: {
          sourceType: artifact.sourceType,
          title: artifact.title,
        },
      });
    }

    if (endOffset === normalizedBody.length) {
      break;
    }

    startOffset = Math.max(endOffset - overlap, startOffset + 1);
  }

  return chunks;
}

function stableChunkId(artifactId: string, sequence: number): string {
  return crypto.createHash("sha1").update(`${artifactId}:${sequence}`).digest("hex").slice(0, 20);
}
