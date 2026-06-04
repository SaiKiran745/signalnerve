import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { createFileGraphRepository, setGraphRepository } from "@/server/graph/repository";
import {
  createFileMemoryRepository,
  replaceChunksForArtifacts,
  replaceEmbeddingsForChunks,
  resetMemoryStore,
  setMemoryRepository,
  upsertArtifacts,
} from "./store";
import { describeRetrievalRuntime, retrieveRelevantEvidence } from "./retrieval";

describe("hybrid retrieval ranking", () => {
  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random()}`;
    process.env.MEMORY_REPOSITORY = "file";
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", `company-brain-retrieval-${suffix}.json`)),
    );
    setGraphRepository(
      createFileGraphRepository(path.join("/tmp", `company-brain-retrieval-graph-${suffix}.json`)),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("uses source type, keyword, confidence, and vector-safe fallback ranking", async () => {
    const user = getPlaceholderSession();
    const artifacts = [
      artifact("artifact_github", "GITHUB", "Engineering update", "status update"),
      artifact("artifact_slack", "SLACK", "General note", "status update"),
    ];
    const chunks = artifacts.map((item) => ({
      id: `chunk_${item.id}`,
      organizationId: user.organizationId,
      artifactId: item.id,
      sequence: 0,
      content: item.body,
      tokenCount: 2,
      startOffset: 0,
      endOffset: item.body.length,
      metadata: {},
    }));

    await upsertArtifacts(artifacts);
    await replaceChunksForArtifacts(
      chunks,
      artifacts.map((item) => item.id),
    );
    await replaceEmbeddingsForChunks(
      chunks.map((chunk) => ({
        id: `embedding_${chunk.id}`,
        organizationId: user.organizationId,
        chunkId: chunk.id,
        provider: "test",
        model: "test",
        dimensions: 3,
        vector: [0, 0, 0],
        createdAt: new Date().toISOString(),
      })),
      chunks.map((chunk) => chunk.id),
    );

    const evidence = await retrieveRelevantEvidence({
      user,
      question: "engineering status",
      limit: 2,
    });

    expect(evidence[0]?.artifact.sourceType).toBe("GITHUB");
    expect(describeRetrievalRuntime().rankSignals).toContain("graph relevance");
  });

  it("prioritizes real GitHub artifacts for repo, issue, and PR questions", async () => {
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_github_issue",
        "GITHUB",
        "Export timeout issue",
        "Issue #42 in acme/app\nState: open\nLabels: bug\nExport timeout is stale and has no owner.",
        { dataMode: "real", integrationMode: "real", repository: "acme/app" },
      ),
      artifact(
        "artifact_real_github_pr",
        "GITHUB",
        "Improve export worker",
        "Pull request #77 in acme/app\nState: open\nPR changes export worker retry behavior.",
        { dataMode: "real", integrationMode: "real", repository: "acme/app" },
      ),
      artifact(
        "artifact_demo_slack",
        "SLACK",
        "Demo roadmap discussion",
        "Demo team mentioned export timeout in a sample customer thread.",
        { dataMode: "demo" },
      ),
    ];
    const chunks = artifacts.map((item) => ({
      id: `chunk_${item.id}`,
      organizationId: user.organizationId,
      artifactId: item.id,
      sequence: 0,
      content: item.body,
      tokenCount: item.body.split(/\s+/).length,
      startOffset: 0,
      endOffset: item.body.length,
      metadata: {},
    }));

    await upsertArtifacts(artifacts);
    await replaceChunksForArtifacts(
      chunks,
      artifacts.map((item) => item.id),
    );
    await replaceEmbeddingsForChunks(
      chunks.map((chunk) => ({
        id: `embedding_${chunk.id}`,
        organizationId: user.organizationId,
        chunkId: chunk.id,
        provider: "test",
        model: "test",
        dimensions: 3,
        vector: [0, 0, 0],
        createdAt: new Date().toISOString(),
      })),
      chunks.map((chunk) => chunk.id),
    );

    const repoEvidence = await retrieveRelevantEvidence({
      user,
      question: "What changed recently in this repo?",
      limit: 3,
    });
    const issueEvidence = await retrieveRelevantEvidence({
      user,
      question: "Which issues are stale?",
      limit: 3,
    });
    const prEvidence = await retrieveRelevantEvidence({
      user,
      question: "Which PRs changed important parts of the product?",
      limit: 3,
    });

    expect(repoEvidence.every((item) => item.artifact.sourceType === "GITHUB")).toBe(true);
    expect(repoEvidence.every((item) => item.artifact.metadata.dataMode === "real")).toBe(true);
    expect(issueEvidence[0]?.artifact.id).toBe("artifact_real_github_issue");
    expect(prEvidence[0]?.artifact.id).toBe("artifact_real_github_pr");
  });

  it("returns no evidence for unmatched real GitHub repo questions", async () => {
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_github_issue",
        "GITHUB",
        "Export timeout issue",
        "Issue #42 in acme/app\nState: open\nExport timeout is stale and has no owner.",
        { dataMode: "real", integrationMode: "real", repository: "acme/app" },
      ),
      artifact(
        "artifact_demo_slack",
        "SLACK",
        "Quantum payroll",
        "Demo sample mentions quantum payroll.",
        { dataMode: "demo" },
      ),
    ];
    const chunks = artifacts.map((item) => ({
      id: `chunk_${item.id}`,
      organizationId: user.organizationId,
      artifactId: item.id,
      sequence: 0,
      content: item.body,
      tokenCount: item.body.split(/\s+/).length,
      startOffset: 0,
      endOffset: item.body.length,
      metadata: {},
    }));

    await upsertArtifacts(artifacts);
    await replaceChunksForArtifacts(
      chunks,
      artifacts.map((item) => item.id),
    );
    await replaceEmbeddingsForChunks(
      chunks.map((chunk) => ({
        id: `embedding_${chunk.id}`,
        organizationId: user.organizationId,
        chunkId: chunk.id,
        provider: "test",
        model: "test",
        dimensions: 3,
        vector: [0, 0, 0],
        createdAt: new Date().toISOString(),
      })),
      chunks.map((chunk) => chunk.id),
    );

    const evidence = await retrieveRelevantEvidence({
      user,
      question: "Does this repo mention quantum payroll?",
      limit: 3,
    });

    expect(evidence).toHaveLength(0);
  });
});

function artifact(
  id: string,
  sourceType: "GITHUB" | "SLACK",
  title: string,
  body: string,
  metadata: Record<string, unknown> = {},
) {
  const user = getPlaceholderSession();
  return {
    id,
    organizationId: user.organizationId,
    sourceConnectionId: `connection_${sourceType.toLowerCase()}`,
    sourceType,
    externalId: id,
    title,
    body,
    author: "Test",
    createdAt: "2026-05-31T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
    url: "https://example.com",
    kind: sourceType === "GITHUB" ? ("ISSUE" as const) : ("MESSAGE" as const),
    metadata,
    permissions: {
      visibility: "organization" as const,
      allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"] as const,
      allowedUserIds: [],
    },
    ingestionStatus: "ingested" as const,
    confidence: "high" as const,
  };
}
