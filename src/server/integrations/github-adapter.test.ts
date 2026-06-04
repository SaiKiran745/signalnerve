import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubIntegrationAdapter } from "./github-adapter";

describe("GitHub real-ready adapter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes GitHub issues and pull requests into source artifacts", async () => {
    const adapter = new GitHubIntegrationAdapter();
    const connection = {
      id: "connection_github",
      organizationId: "org_1",
      sourceType: "GITHUB" as const,
      displayName: "GitHub",
      config: { token: "test-token", repositories: ["acme/app"] },
    };
    const artifact = await adapter.normalizeArtifact(
      {
        id: 123,
        number: 42,
        title: "Fix export timeout",
        body: "Customers see export timeout failures.",
        html_url: "https://github.com/acme/app/issues/42",
        state: "open",
        user: { login: "octo" },
        assignees: [{ login: "sai" }],
        created_at: "2026-05-31T00:00:00.000Z",
        updated_at: "2026-06-01T00:00:00.000Z",
        closed_at: null,
        labels: [{ name: "customer" }],
        repository: "acme/app",
        commentsText: "octo: Fixes #7",
      },
      connection,
    );

    expect(artifact.organizationId).toBe("org_1");
    expect(artifact.sourceType).toBe("GITHUB");
    expect(artifact.kind).toBe("ISSUE");
    expect(artifact.externalId).toBe("acme/app#42");
    expect(artifact.metadata.repository).toBe("acme/app");
    expect(artifact.metadata.dataMode).toBe("real");
    expect(artifact.metadata.sourceProvider).toBe("github");
    expect(artifact.metadata.repoOwner).toBe("acme");
    expect(artifact.metadata.repoName).toBe("app");
    expect(artifact.metadata.author).toBe("octo");
    expect(artifact.metadata.assignees).toEqual(["sai"]);
    expect(artifact.metadata.commentsIncluded).toBe(true);
    expect(artifact.metadata.linkedReferences).toEqual([7]);
    expect(artifact.permissions.visibility).toBe("organization");
  });

  it("handles empty bodies, deleted users, and duplicate-stable IDs", async () => {
    const adapter = new GitHubIntegrationAdapter();
    const connection = {
      id: "connection_github",
      organizationId: "org_1",
      sourceType: "GITHUB" as const,
      displayName: "GitHub",
      config: { token: "test-token", repositories: ["acme/app"] },
    };
    const artifact = await adapter.normalizeArtifact(
      {
        id: 456,
        number: 88,
        title: "Private repo issue without body",
        body: "",
        html_url: "https://github.com/acme/app/issues/88",
        state: "open",
        user: null,
        created_at: "2026-05-31T00:00:00.000Z",
        updated_at: "2026-06-01T00:00:00.000Z",
        labels: [],
        repository: "acme/app",
      },
      connection,
    );
    const duplicate = await adapter.normalizeArtifact(
      {
        id: 456,
        number: 88,
        title: "Private repo issue without body",
        body: null,
        html_url: "https://github.com/acme/app/issues/88",
        state: "open",
        user: null,
        created_at: "2026-05-31T00:00:00.000Z",
        updated_at: "2026-06-01T00:00:00.000Z",
        labels: [],
        repository: "acme/app",
      },
      connection,
    );

    expect(artifact.author).toBe("deleted-user");
    expect(artifact.body).toContain("No description provided.");
    expect(duplicate.id).toBe(artifact.id);
  });

  it("reports GitHub connection errors without ingesting", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad token", { status: 401 })),
    );
    const adapter = new GitHubIntegrationAdapter();
    const result = await adapter.testConnection({
      id: "connection_github",
      organizationId: "org_1",
      sourceType: "GITHUB",
      displayName: "GitHub",
      config: { token: "bad", repositories: ["acme/app"] },
    });

    expect(result.ok).toBe(false);
    expect(result.message).toContain("401");
    expect(result.message).toContain("token");
  });

  it("explains common GitHub access failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("rate limit", { status: 403, headers: { "x-ratelimit-remaining": "0" } }),
      ),
    );
    const adapter = new GitHubIntegrationAdapter();
    const rateLimited = await adapter.testConnection({
      id: "connection_github",
      organizationId: "org_1",
      sourceType: "GITHUB",
      displayName: "GitHub",
      config: { token: "token", repositories: ["acme/app"] },
    });

    expect(rateLimited.message).toContain("rate limit");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not found", { status: 404 })),
    );
    const notFound = await adapter.testConnection({
      id: "connection_github",
      organizationId: "org_1",
      sourceType: "GITHUB",
      displayName: "GitHub",
      config: { token: "token", repositories: ["acme/app"] },
    });

    expect(notFound.message).toContain("Repository not found or token does not have access");
  });
});
