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
      {
        id: "artifact_github_readme",
        organizationId: user.organizationId,
        sourceConnectionId: "connection_github",
        sourceType: "GITHUB",
        externalId: "acme/app:repository_readme:README.md",
        title: "README for acme/app",
        body: "Repository README for acme/app.",
        author: "github",
        createdAt: "2026-05-31T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
        url: "https://github.com/acme/app/blob/main/README.md",
        kind: "DOCUMENT",
        metadata: {
          dataMode: "real",
          artifactKind: "repository_readme",
          repository: "acme/app",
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
      {
        id: "artifact_github_tree",
        organizationId: user.organizationId,
        sourceConnectionId: "connection_github",
        sourceType: "GITHUB",
        externalId: "acme/app:repository_file_tree:/",
        title: "Top-level file tree for acme/app",
        body: "Repository file tree for acme/app.",
        author: "github",
        createdAt: "2026-05-31T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
        url: "https://github.com/acme/app/tree/main",
        kind: "DOCUMENT",
        metadata: {
          dataMode: "real",
          artifactKind: "repository_file_tree",
          repository: "acme/app",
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
      {
        id: "artifact_github_package",
        organizationId: user.organizationId,
        sourceConnectionId: "connection_github",
        sourceType: "GITHUB",
        externalId: "acme/app:repository_package:package.json",
        title: "package.json in acme/app",
        body: "Package name: signalnerve.",
        author: "github",
        createdAt: "2026-05-31T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
        url: "https://github.com/acme/app/blob/main/package.json",
        kind: "DOCUMENT",
        metadata: {
          dataMode: "real",
          artifactKind: "repository_package",
          repository: "acme/app",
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
      {
        id: "artifact_slack_blocker",
        organizationId: user.organizationId,
        sourceConnectionId: "connection_slack",
        sourceType: "SLACK",
        externalId: "T123:C123:1780000000.000100",
        title: "#engineering: API rollout blocker",
        body: "Blocker this week: API rollout is stuck on rate limit handling.",
        author: "U123",
        createdAt: "2026-05-31T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
        url: "https://signalnerve.slack.com/archives/C123/p1780000000000100",
        kind: "MESSAGE",
        metadata: {
          dataMode: "real",
          integrationMode: "real",
          sourceProvider: "Slack",
          artifactKind: "slack_thread",
          workspaceName: "SignalNerve",
          workspaceId: "T123",
          channelName: "engineering",
          channelId: "C123",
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
        {
          id: "chunk_readme",
          organizationId: user.organizationId,
          artifactId: "artifact_github_readme",
          sequence: 0,
          content: "Repository README for acme/app.",
          tokenCount: 5,
          startOffset: 0,
          endOffset: 29,
          metadata: {},
        },
      ],
      ["artifact_github_1", "artifact_github_readme"],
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

    expect(summary.artifactCount).toBe(4);
    expect(summary.realArtifactCount).toBe(4);
    expect(summary.demoArtifactCount).toBe(0);
    expect(summary.chunkCount).toBe(2);
    expect(summary.embeddingCount).toBe(1);
    expect(summary.askCanUseRealGitHub).toBe(true);
    expect(summary.repoOverviewArtifactCount).toBe(3);
    expect(summary.readmeIngested).toBe(true);
    expect(summary.fileTreeIngested).toBe(true);
    expect(summary.packageJsonIngested).toBe(true);
    expect(summary.repoOverviewAnswerable).toBe(true);
    expect(summary.sourceCoverage.commentsIncluded).toBe(1);
    expect(summary.missingFields.assignees).toBe(1);
    expect(summary.topLabels[0]).toEqual({ label: "bug", count: 1 });
    expect(summary.graphExtraction.hasRun).toBe(false);
    expect(summary.realDataIntelligence.alertCount).toBe(0);
    expect(summary.sampleRealArtifacts[0]?.title).toBe("Export timeout");
    expect(summary.slack.connected).toBe(false);
    expect(summary.slack.workspaceName).toBe("SignalNerve");
    expect(summary.slack.artifactCount).toBe(1);
    expect(summary.slack.threadCount).toBe(1);
    expect(summary.slack.askReady).toBe(true);
    expect(summary.slack.sampleArtifacts[0]?.channel).toBe("engineering");
    expect(summary.askVerification).toHaveLength(5);
    expect(
      summary.askVerification.find((item) => item.question === "What does this repo contain?"),
    ).toMatchObject({
      passed: true,
      citationCount: 1,
      realGitHubCitationCount: 1,
      demoDataUsed: false,
    });
  });
});
