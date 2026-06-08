import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import {
  createFileMemoryRepository,
  resetMemoryStore,
  setMemoryRepository,
  upsertArtifacts,
} from "@/server/memory/store";
import type { SourceArtifact, SourceConnectionView } from "@/types/company-brain";
import { attachGitHubStateToConnections, getGitHubSourceState } from "./github-connection-state";

describe("GitHub connection state", () => {
  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random()}`;
    process.env.MEMORY_REPOSITORY = "file";
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", `company-brain-github-state-${suffix}.json`)),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("infers the active repo from persisted real GitHub artifacts", async () => {
    const user = getPlaceholderSession();
    await upsertArtifacts([
      artifact("artifact_package", "repository_package", "package.json in acme/app"),
      artifact("artifact_tree", "repository_file_tree", "Top-level file tree for acme/app"),
      artifact("artifact_summary", "repository_source_summary", "Source summary for acme/app"),
    ]);

    const state = await getGitHubSourceState(user);

    expect(state.connected).toBe(true);
    expect(state.activeRepo).toBe("acme/app");
    expect(state.owner).toBe("acme");
    expect(state.repo).toBe("app");
    expect(state.artifactCount).toBe(3);
    expect(state.repoOverviewReady).toBe(true);
    expect(state.tokenConfigured).toBe(false);
  });

  it("attaches safe active repo metadata without returning a token value", () => {
    const connection: SourceConnectionView = {
      id: "connection_github",
      organizationId: "local-org",
      sourceType: "GITHUB",
      displayName: "GitHub",
      status: "DISCONNECTED",
      artifactCount: 0,
      metadata: { token: "[redacted]", hasToken: true },
      integrationMode: "real-ready",
    };

    const [githubConnection] = attachGitHubStateToConnections([connection], {
      connected: true,
      activeRepo: "acme/app",
      owner: "acme",
      repo: "app",
      artifactCount: 7,
      repoOverviewReady: true,
      syncScope: { includeReadme: true },
      tokenConfigured: true,
      status: "ACTIVE",
      lastSyncedAt: "2026-06-01T00:00:00.000Z",
    });

    expect(githubConnection?.status).toBe("ACTIVE");
    expect(githubConnection?.artifactCount).toBe(7);
    expect(githubConnection?.metadata.activeRepo).toBe("acme/app");
    expect(githubConnection?.metadata.repositories).toEqual(["acme/app"]);
    expect(githubConnection?.metadata.tokenConfigured).toBe(true);
    expect(githubConnection?.metadata.token).toBe("[redacted]");
  });
});

function artifact(id: string, artifactKind: string, title: string): SourceArtifact {
  return {
    id,
    organizationId: "local-org",
    sourceConnectionId: "connection_github",
    sourceType: "GITHUB",
    externalId: `acme/app:${artifactKind}:${id}`,
    title,
    body: `${title}\nRepository: acme/app`,
    author: "github",
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
    url: `https://github.com/acme/app/${id}`,
    kind: "DOCUMENT",
    metadata: {
      dataMode: "real",
      integrationMode: "real",
      repository: "acme/app",
      artifactKind,
    },
    permissions: {
      visibility: "organization",
      allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
      allowedUserIds: [],
    },
    ingestionStatus: "ingested",
    confidence: "high",
  };
}
