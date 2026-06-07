import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { syncAllSources } from "./ingestion-service";
import { answerCompanyMemoryQuestion } from "./query-service";
import {
  createFileMemoryRepository,
  replaceChunksForArtifacts,
  replaceEmbeddingsForChunks,
  resetMemoryStore,
  setMemoryRepository,
  upsertArtifacts,
} from "./store";

describe("company memory query service", () => {
  beforeEach(async () => {
    process.env.MEMORY_REPOSITORY = "file";
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", "company-brain-query-test.json")),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("answers with citations from ingested demo memory", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);

    const result = await answerCompanyMemoryQuestion({
      user,
      question: "What changed in the product roadmap?",
    });

    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.answer).toContain("Based on the retrieved company memory");
    expect(result.retrievedEvidence.length).toBeGreaterThan(0);
  });

  it("answers repo questions with real GitHub citations instead of demo data", async () => {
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
        "Export timeout sample discussion",
        "Demo data says support mentioned export timeout.",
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

    const result = await answerCompanyMemoryQuestion({
      user,
      question: "Which issues are stale in this repo?",
    });

    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.citations.every((citation) => citation.sourceType === "GITHUB")).toBe(true);
    expect(
      result.retrievedEvidence.every((item) => item.artifact.metadata.dataMode === "real"),
    ).toBe(true);
    expect(result.sourceScopeLabel).toBe("Real GitHub");
  });

  it("answers repo overview questions using README and file tree citations", async () => {
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_github_readme",
        "GITHUB",
        "README for acme/app",
        "Repository README\nRepository: acme/app\nSignalNerve is a Next.js product that turns company work into operating intelligence.",
        {
          dataMode: "real",
          integrationMode: "real",
          repository: "acme/app",
          artifactKind: "repository_readme",
        },
        "DOCUMENT",
      ),
      artifact(
        "artifact_real_github_tree",
        "GITHUB",
        "Top-level file tree for acme/app",
        "Repository file tree\nRepository: acme/app\nTop-level entries:\nfile: package.json\ndirectory: src\nImportant paths:\nsrc/app/page.tsx\nsrc/server/memory/query-service.ts",
        {
          dataMode: "real",
          integrationMode: "real",
          repository: "acme/app",
          artifactKind: "repository_file_tree",
        },
        "DOCUMENT",
      ),
      artifact(
        "artifact_demo_slack",
        "SLACK",
        "Demo repo description",
        "Demo data says this repository contains a fake roadmap.",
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

    const result = await answerCompanyMemoryQuestion({
      user,
      question: "What does this repo contain?",
      sourceScope: "real_github",
    });

    expect(result.confidence).not.toBe("insufficient");
    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.citations.every((citation) => citation.sourceType === "GITHUB")).toBe(true);
    expect(
      result.retrievedEvidence.some(
        (item) => item.artifact.metadata.artifactKind === "repository_readme",
      ),
    ).toBe(true);
    expect(result.answer).toContain("Based on the retrieved company memory");
  });

  it("returns insufficient evidence when real GitHub chunks do not match a repo question", async () => {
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
        "Demo data says quantum payroll was discussed.",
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

    const result = await answerCompanyMemoryQuestion({
      user,
      question: "Does this repo mention quantum payroll?",
    });

    expect(result.confidence).toBe("insufficient");
    expect(result.citations).toHaveLength(0);
    expect(result.retrievedEvidence).toHaveLength(0);
    expect(result.answer).toBe(
      "GitHub is connected, but repo overview artifacts are missing. Resync with README, file tree, and source summaries enabled.",
    );
  });
});

function artifact(
  id: string,
  sourceType: "GITHUB" | "SLACK",
  title: string,
  body: string,
  metadata: Record<string, unknown>,
  kind?: "ISSUE" | "MESSAGE" | "DOCUMENT",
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
    kind: kind ?? (sourceType === "GITHUB" ? ("ISSUE" as const) : ("MESSAGE" as const)),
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
