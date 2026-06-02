import { describe, expect, it } from "vitest";
import { assertAnswerHasCitations, buildCitation } from "./provider";
import type { AiAnswer, QueryEvidence } from "@/types/company-brain";

const evidence: QueryEvidence = {
  score: 0.8,
  artifact: {
    id: "artifact_1",
    organizationId: "org_1",
    sourceConnectionId: "connection_1",
    sourceType: "GITHUB",
    kind: "PULL_REQUEST",
    title: "Traceable ingestion",
    url: "https://github.com/example/repo/pull/1",
    externalId: "1",
    body: "Preserve source URLs and authorship before AI transforms the artifact.",
    author: "Engineering",
    createdAt: "2026-05-25T10:00:00.000Z",
    updatedAt: "2026-05-25T10:00:00.000Z",
    metadata: {},
    permissions: {
      visibility: "organization",
      allowedRoles: ["OWNER"],
      allowedUserIds: [],
    },
    ingestionStatus: "ingested",
    confidence: "high",
  },
  chunk: {
    id: "chunk_1",
    organizationId: "org_1",
    artifactId: "artifact_1",
    sequence: 0,
    content: "Preserve source URLs and authorship before AI transforms the artifact.",
    tokenCount: 10,
    startOffset: 0,
    endOffset: 68,
    metadata: {},
  },
};

describe("AI citation policy", () => {
  it("builds citations from source artifacts", () => {
    expect(buildCitation(evidence, "high")).toEqual({
      artifactId: "artifact_1",
      chunkId: "chunk_1",
      title: "Traceable ingestion",
      sourceType: "GITHUB",
      url: "https://github.com/example/repo/pull/1",
      quote: "Preserve source URLs and authorship before AI transforms the artifact.",
      confidence: "high",
    });
  });

  it("rejects AI answers without citations", () => {
    const answer: AiAnswer = {
      answer: "No sources here",
      citations: [],
      provider: "mock",
      model: "mock",
      confidence: "insufficient",
      evidenceLabel: "No evidence",
    };

    expect(() => assertAnswerHasCitations(answer)).toThrow("AI answers must include");
  });
});
