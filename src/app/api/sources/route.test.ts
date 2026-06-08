import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "./route";
import {
  createFileMemoryRepository,
  resetMemoryStore,
  setMemoryRepository,
  upsertArtifacts,
} from "@/server/memory/store";
import { getPlaceholderSession } from "@/server/auth/session";
import type { SourceArtifact } from "@/types/company-brain";

describe("sources API", () => {
  const previousAuthMode = process.env.AUTH_MODE;

  beforeEach(async () => {
    process.env.AUTH_MODE = "required";
    process.env.MEMORY_REPOSITORY = "file";
    const suffix = `${Date.now()}-${Math.random()}`;
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", `company-brain-sources-api-${suffix}.json`)),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  afterEach(() => {
    process.env.AUTH_MODE = previousAuthMode;
  });

  it("returns persisted active GitHub repo state after reload", async () => {
    await upsertArtifacts([
      artifact("artifact_readme", "repository_readme", "README for acme/app"),
      artifact("artifact_tree", "repository_file_tree", "Top-level file tree for acme/app"),
    ]);

    const response = await GET(authenticatedRequest());
    const body = await response.json();
    const githubConnection = body.connections.find(
      (connection: { sourceType: string }) => connection.sourceType === "GITHUB",
    );

    expect(response.status).toBe(200);
    expect(body.github.connected).toBe(true);
    expect(body.github.activeRepo).toBe("acme/app");
    expect(body.github.artifactCount).toBe(2);
    expect(githubConnection.metadata.activeRepo).toBe("acme/app");
    expect(githubConnection.metadata.repositories).toEqual(["acme/app"]);
    expect(JSON.stringify(body)).not.toContain("ghp_secret");
  });
});

function authenticatedRequest() {
  return new Request("http://localhost/api/sources", {
    headers: {
      "x-company-brain-user-id": "user-test",
      "x-company-brain-org-id": "local-org",
      "x-company-brain-email": "test@example.com",
      "x-company-brain-role": "ADMIN",
    },
  });
}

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
