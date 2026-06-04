import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { createFileActionRepository, setActionRepository } from "@/server/actions/repository";
import { createFileGraphRepository, setGraphRepository } from "@/server/graph/repository";
import {
  createFileIntelligenceRepository,
  setIntelligenceRepository,
} from "@/server/intelligence/repository";
import {
  createFileMemoryRepository,
  replaceChunksForArtifacts,
  replaceEmbeddingsForChunks,
  resetMemoryStore,
  setMemoryRepository,
  upsertArtifacts,
} from "@/server/memory/store";
import { getGitHubQASummary } from "./github-qa";

describe("GitHub real workspace QA", () => {
  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random()}`;
    process.env.MEMORY_REPOSITORY = "file";
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", `company-brain-github-qa-${suffix}.json`)),
    );
    setGraphRepository(
      createFileGraphRepository(path.join("/tmp", `company-brain-github-graph-${suffix}.json`)),
    );
    setIntelligenceRepository(
      createFileIntelligenceRepository(
        path.join("/tmp", `company-brain-github-intelligence-${suffix}.json`),
      ),
    );
    setActionRepository(
      createFileActionRepository(path.join("/tmp", `company-brain-github-actions-${suffix}.json`)),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("summarizes GitHub artifacts, chunks, embeddings, and missing metadata", async () => {
    const user = getPlaceholderSession();
    await upsertArtifacts([
      {
        id: "artifact_github_1",
        organizationId: user.organizationId,
        sourceConnectionId: "connection_github",
        sourceType: "GITHUB",
        externalId: "acme/app#42",
        title: "Export timeout",
        body: "Customers report timeout failures.",
        author: "octo",
        createdAt: "2026-05-31T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
        url: "https://github.com/acme/app/issues/42",
        kind: "ISSUE",
        metadata: {
          dataMode: "real",
          labels: ["bug"],
          assignees: [],
          commentsIncluded: true,
          integrationMode: "real",
        },
        permissions: {
          visibility: "organization",
          allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
          allowedUserIds: [],
        },
        ingestionStatus: "ingested",
        confidence: "high",
      },
    ]);
    await replaceChunksForArtifacts(
      [
        {
          id: "chunk_1",
          organizationId: user.organizationId,
          artifactId: "artifact_github_1",
          sequence: 0,
          content: "Customers report timeout failures.",
          tokenCount: 5,
          startOffset: 0,
          endOffset: 35,
          metadata: {},
        },
      ],
      ["artifact_github_1"],
    );
    await replaceEmbeddingsForChunks(
      [
        {
          id: "embedding_1",
          organizationId: user.organizationId,
          chunkId: "chunk_1",
          provider: "mock",
          model: "mock",
          dimensions: 4,
          vector: [0.1, 0.2, 0.3, 0.4],
          createdAt: "2026-06-01T00:00:00.000Z",
        },
      ],
      ["chunk_1"],
    );

    const summary = await getGitHubQASummary(user);

    expect(summary.artifactCount).toBe(1);
    expect(summary.realArtifactCount).toBe(1);
    expect(summary.demoArtifactCount).toBe(0);
    expect(summary.chunkCount).toBe(1);
    expect(summary.embeddingCount).toBe(1);
    expect(summary.askCanUseRealGitHub).toBe(true);
    expect(summary.sourceCoverage.commentsIncluded).toBe(1);
    expect(summary.missingFields.assignees).toBe(1);
    expect(summary.topLabels[0]).toEqual({ label: "bug", count: 1 });
    expect(summary.graphExtraction.hasRun).toBe(false);
    expect(summary.realDataIntelligence.alertCount).toBe(0);
    expect(summary.sampleRealArtifacts[0]?.title).toBe("Export timeout");
  });
});
