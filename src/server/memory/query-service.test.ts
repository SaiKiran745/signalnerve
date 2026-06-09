import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const previousHideDemoData = process.env.HIDE_DEMO_DATA_FROM_ASK;

describe("company memory query service", () => {
  beforeEach(async () => {
    process.env.MEMORY_REPOSITORY = "file";
    restoreHideDemoData();
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", "company-brain-query-test.json")),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    restoreHideDemoData();
  });

  it("answers with citations from ingested demo memory", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);

    const result = await answerCompanyMemoryQuestion({
      user,
      question: "What changed in the product roadmap?",
    });

    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.answer).toContain("Based on the retrieved evidence");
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
    expect(result.answer).toContain("This repository appears to contain");
    expect(result.answer).not.toContain("[1] GITHUB");
    expect(result.answer).not.toContain("URL:");
  });

  it("uses OpenAI for Ask without returning raw evidence dumps", async () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("AI_MODEL", "gpt-test");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              output_text:
                "Based on the retrieved SignalNerve evidence:\n[1] GITHUB: README for acme/app\n[2] GITHUB: Top-level file tree for acme/app",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_github_readme_openai",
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
        "artifact_real_github_tree_openai",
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

    expect(result.provider).toBe("openai");
    expect(result.answer).toContain("This repository appears to contain");
    expect(result.answer).not.toContain("Based on the retrieved SignalNerve evidence");
    expect(result.answer).not.toContain("[1] GITHUB");
    expect(result.citations).toHaveLength(2);
  });

  it("answers repo overview questions using a generated overview when README is absent", async () => {
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_github_generated_overview",
        "GITHUB",
        "Generated repository overview for acme/app",
        "Generated repository overview\nRepository: acme/app\nMain framework/library: Next.js\nMain app areas/routes: src/app/page.tsx; src/app/api/health/route.ts\nBackend/data layer: Prisma, Postgres, API routes\nFile paths used:\npackage.json\nsrc/app/page.tsx\nprisma/schema.prisma",
        {
          dataMode: "real",
          integrationMode: "real",
          repository: "acme/app",
          artifactKind: "repository_generated_overview",
          sourceArtifactIds: ["artifact_real_github_package", "artifact_real_github_tree"],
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
    expect(result.retrievedEvidence[0]?.artifact.metadata.artifactKind).toBe(
      "repository_generated_overview",
    );
    expect(result.citations.every((citation) => citation.sourceType === "GITHUB")).toBe(true);
    expect(result.answer).toContain("This repository appears to contain");
    expect(result.answer).not.toContain("[1] GITHUB");
  });

  it("does not answer stale issue questions from package or config files", async () => {
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_github_package",
        "GITHUB",
        "package.json in acme/app",
        "Package scripts mention stale checks, owner labels, and blocked builds.",
        {
          dataMode: "real",
          integrationMode: "real",
          repository: "acme/app",
          artifactKind: "repository_package",
        },
        "DOCUMENT",
      ),
      artifact(
        "artifact_real_github_config",
        "GITHUB",
        "tsconfig.json in acme/app",
        "Config file mentions stale compiler settings.",
        {
          dataMode: "real",
          integrationMode: "real",
          repository: "acme/app",
          artifactKind: "repository_config",
        },
        "DOCUMENT",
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
      question: "Which issues are stale?",
      sourceScope: "real_github",
    });

    expect(result.confidence).toBe("insufficient");
    expect(result.citations).toHaveLength(0);
    expect(result.answer).toBe(
      "I do not have enough GitHub issue or pull request evidence to identify stale work. Sync issues and pull requests with updated dates enabled.",
    );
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
      "GitHub is connected, but repo structure evidence is missing. Resync with file tree, package.json, and source summaries enabled.",
    );
  });

  it("hides demo data from Ask when design-partner mode requires real GitHub evidence", async () => {
    process.env.HIDE_DEMO_DATA_FROM_ASK = "true";
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_demo_slack",
        "SLACK",
        "Demo-only roadmap",
        "Demo data says roadmap launch is ready.",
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

    const result = await answerCompanyMemoryQuestion({
      user,
      question: "What changed this week?",
    });

    expect(result.sourceScope).toBe("all_real");
    expect(result.retrievedEvidence).toHaveLength(0);
    expect(result.citations).toHaveLength(0);
  });

  it("answers Slack communication questions from real Slack artifacts and ignores demo data", async () => {
    process.env.HIDE_DEMO_DATA_FROM_ASK = "true";
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_slack_blocker",
        "SLACK",
        "#engineering: API rollout blocker",
        "engineering-lead: Blocker this week: API rollout is stuck on rate limit handling. Decision: keep rollout paused until retry telemetry lands.",
        {
          dataMode: "real",
          integrationMode: "real",
          sourceProvider: "Slack",
          artifactKind: "slack_thread",
          workspaceName: "SignalNerve",
          channelName: "engineering",
        },
      ),
      artifact(
        "artifact_demo_slack_noise",
        "SLACK",
        "Demo blocker",
        "Demo data says a fake customer blocker appeared.",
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
      question: "What blockers came up this week?",
    });

    expect(result.sourceScope).toBe("all_real");
    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.citations.every((citation) => citation.sourceType === "SLACK")).toBe(true);
    expect(
      result.retrievedEvidence.every((item) => item.artifact.metadata.dataMode === "real"),
    ).toBe(true);
    expect(result.answer).not.toContain("fake customer");
  });

  it("answers cross-source questions with real Slack and GitHub evidence", async () => {
    process.env.HIDE_DEMO_DATA_FROM_ASK = "true";
    const user = getPlaceholderSession();
    const artifacts = [
      artifact(
        "artifact_real_github_issue_42",
        "GITHUB",
        "Issue #42: Retry telemetry for API rollout",
        "Issue #42 in acme/app\nState: open\nAPI rollout is blocked until retry telemetry is added.",
        {
          dataMode: "real",
          integrationMode: "real",
          repository: "acme/app",
          artifactKind: "issue",
          number: 42,
        },
      ),
      artifact(
        "artifact_real_slack_thread_42",
        "SLACK",
        "#engineering: API rollout blocked",
        "engineering-lead: The acme/app rollout is blocked. This relates to GitHub issue #42 and retry telemetry.",
        {
          dataMode: "real",
          integrationMode: "real",
          sourceProvider: "Slack",
          artifactKind: "slack_thread",
          workspaceName: "SignalNerve",
          channelName: "engineering",
        },
      ),
      artifact(
        "artifact_demo_slack_cross_noise",
        "SLACK",
        "Demo issue discussion",
        "Demo data says a fake GitHub issue is related.",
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
      question: "Which Slack discussions relate to GitHub work?",
      sourceScope: "github_slack",
    });

    expect(result.sourceScopeLabel).toBe("GitHub + Slack");
    expect(result.citations.some((citation) => citation.sourceType === "SLACK")).toBe(true);
    expect(result.citations.some((citation) => citation.sourceType === "GITHUB")).toBe(true);
    expect(
      result.retrievedEvidence.every((item) => item.artifact.metadata.dataMode === "real"),
    ).toBe(true);
    expect(result.answer).not.toContain("fake GitHub");
  });
});

function restoreHideDemoData() {
  if (previousHideDemoData === undefined) {
    delete process.env.HIDE_DEMO_DATA_FROM_ASK;
  } else {
    process.env.HIDE_DEMO_DATA_FROM_ASK = previousHideDemoData;
  }
}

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
