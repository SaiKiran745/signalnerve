import type { AuthenticatedUser, EvidenceConfidence, QueryEvidence } from "@/types/company-brain";
import { getEmbeddingProvider, cosineSimilarity } from "@/server/ai/embedding-provider";
import { listChunks, listEmbeddings, listArtifactsForUser } from "@/server/memory/store";
import { getGraphSnapshot } from "@/server/graph/extraction-service";

export async function retrieveRelevantEvidence(params: {
  user: AuthenticatedUser;
  question: string;
  limit?: number;
}): Promise<QueryEvidence[]> {
  const provider = getEmbeddingProvider();
  const queryEmbedding = await provider.embed(params.question);
  const embeddings = await listEmbeddings(params.user.organizationId);
  const chunks = await listChunks(params.user.organizationId);
  const accessibleArtifacts = await listArtifactsForUser(params.user);
  const accessibleArtifactIds = new Set(accessibleArtifacts.map((artifact) => artifact.id));
  const artifactsById = new Map(accessibleArtifacts.map((artifact) => [artifact.id, artifact]));
  const graph = await getGraphSnapshot(params.user).catch(() => ({
    nodes: [],
    edges: [],
    evidence: [],
  }));
  const graphArtifactIds = new Set([
    ...graph.nodes.map((node) => node.sourceArtifactId),
    ...graph.edges.map((edge) => edge.sourceArtifactId),
  ]);

  return embeddings
    .map((embedding) => {
      const chunk = chunks.find((item) => item.id === embedding.chunkId);

      if (!chunk || !accessibleArtifactIds.has(chunk.artifactId)) {
        return undefined;
      }

      const artifact = artifactsById.get(chunk.artifactId);

      if (!artifact) {
        return undefined;
      }

      const semanticScore = cosineSimilarity(queryEmbedding, embedding.vector);
      const keywordScore = keywordOverlap(params.question, `${artifact.title} ${chunk.content}`);
      const recencyScore = recencyBoost(artifact.updatedAt);
      const sourceScore = sourceTypeBoost(artifact.sourceType, params.question);
      const graphScore = graphArtifactIds.has(artifact.id) ? 1 : 0;
      const confidenceScore = confidenceBoost(artifact.confidence);
      const rawScore =
        semanticScore * 0.55 +
        keywordScore * 0.22 +
        recencyScore * 0.08 +
        sourceScore * 0.05 +
        graphScore * 0.05 +
        confidenceScore * 0.05;
      const score = keywordScore === 0 && sourceScore < 1 ? Math.min(rawScore, 0.12) : rawScore;

      return {
        chunk,
        artifact,
        score,
      };
    })
    .filter((item): item is QueryEvidence => Boolean(item))
    .sort((left, right) => right.score - left.score)
    .slice(0, params.limit ?? 6);
}

export function describeRetrievalRuntime() {
  return {
    mode: process.env.DATABASE_URL ? "hybrid-pgvector-ready" : "hybrid-file-fallback",
    rankSignals: [
      "vector similarity",
      "keyword overlap",
      "recency",
      "source type",
      "graph relevance",
      "evidence confidence",
    ],
    pgvectorConfigured: Boolean(process.env.DATABASE_URL),
  };
}

export function evidenceConfidence(score: number, evidenceCount: number): EvidenceConfidence {
  if (evidenceCount === 0) {
    return "insufficient";
  }

  if (score >= 0.52 && evidenceCount >= 2) {
    return "high";
  }

  if (score >= 0.34) {
    return "medium";
  }

  if (score >= 0.18) {
    return "low";
  }

  return "insufficient";
}

function keywordOverlap(question: string, content: string): number {
  const stopWords = new Set([
    "the",
    "a",
    "an",
    "and",
    "or",
    "what",
    "were",
    "was",
    "is",
    "in",
    "this",
    "that",
    "made",
    "to",
    "of",
  ]);
  const questionTerms = question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((term) => term && !stopWords.has(term));
  const contentTerms = new Set(
    content
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );

  if (questionTerms.length === 0) {
    return 0;
  }

  const matches = questionTerms.filter((term) => contentTerms.has(term)).length;
  return matches / questionTerms.length;
}

function recencyBoost(updatedAt: string): number {
  const updated = new Date(updatedAt).getTime();

  if (!Number.isFinite(updated)) {
    return 0;
  }

  const ageDays = Math.max(0, (Date.now() - updated) / 86_400_000);
  return Math.max(0, 1 - ageDays / 30);
}

function sourceTypeBoost(sourceType: string, question: string): number {
  const normalized = question.toLowerCase();

  if (normalized.includes("customer") && ["SLACK", "MEETING_TRANSCRIPT"].includes(sourceType)) {
    return 1;
  }

  if (normalized.includes("engineering") && ["GITHUB", "LINEAR", "JIRA"].includes(sourceType)) {
    return 1;
  }

  if (normalized.includes("roadmap") && ["NOTION", "LINEAR", "JIRA"].includes(sourceType)) {
    return 1;
  }

  return 0.35;
}

function confidenceBoost(confidence: EvidenceConfidence): number {
  if (confidence === "high") return 1;
  if (confidence === "medium") return 0.65;
  if (confidence === "low") return 0.35;
  return 0;
}
