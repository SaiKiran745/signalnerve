import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GitHubIntegrationAdapter } from "./github-adapter";

describe("GitHub real-ready adapter", () => {
  beforeEach(() => {
    vi.stubEnv("AI_PROVIDER", "mock");
    vi.stubEnv("OPENAI_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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

  it("ingests README, package.json, file tree, routes, and source summaries", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);

        if (url.endsWith("/repos/acme/app")) {
          return jsonResponse({
            full_name: "acme/app",
            private: false,
            visibility: "public",
            default_branch: "main",
          });
        }

        if (url.includes("/git/trees/main")) {
          return jsonResponse({
            tree: [
              { path: "README.md", type: "blob", size: 200 },
              { path: "package.json", type: "blob", size: 300 },
              { path: "src/app/page.tsx", type: "blob", size: 500 },
              { path: "src/app/api/health/route.ts", type: "blob", size: 500 },
              { path: "src/server/memory/query-service.ts", type: "blob", size: 500 },
              { path: ".env", type: "blob", size: 80 },
              { path: "public/logo.png", type: "blob", size: 900 },
              { path: "node_modules/react/index.js", type: "blob", size: 100 },
            ],
          });
        }

        if (url.includes("/contents/README.md")) {
          return jsonResponse({
            type: "file",
            path: "README.md",
            encoding: "base64",
            size: 200,
            html_url: "https://github.com/acme/app/blob/main/README.md",
            content: Buffer.from(
              "SignalNerve turns company work into operating intelligence.",
            ).toString("base64"),
          });
        }

        if (url.includes("/contents/package.json")) {
          return jsonResponse({
            type: "file",
            path: "package.json",
            encoding: "base64",
            size: 300,
            html_url: "https://github.com/acme/app/blob/main/package.json",
            content: Buffer.from(
              JSON.stringify({
                name: "signalnerve",
                scripts: { build: "next build" },
                dependencies: { next: "15.5.18", react: "19.0.0" },
              }),
            ).toString("base64"),
          });
        }

        if (url.includes("/repos/acme/app/issues")) {
          return jsonResponse([]);
        }

        return new Response("missing", { status: 404 });
      }),
    );

    const adapter = new GitHubIntegrationAdapter();
    const result = await adapter.sync({
      id: "connection_github",
      organizationId: "org_1",
      sourceType: "GITHUB",
      displayName: "GitHub",
      config: {
        token: "test-token",
        repositories: ["acme/app"],
        syncScope: {
          includeIssues: false,
          includePullRequests: false,
          includeReadme: true,
          includeFileTree: true,
          includeKeyFiles: true,
          includeAppSourceSummaries: true,
        },
      },
    });

    expect(
      result.artifacts.some((artifact) => artifact.metadata.artifactKind === "repository_readme"),
    ).toBe(true);
    expect(
      result.artifacts.some((artifact) => artifact.metadata.artifactKind === "repository_package"),
    ).toBe(true);
    expect(
      result.artifacts.some(
        (artifact) => artifact.metadata.artifactKind === "repository_file_tree",
      ),
    ).toBe(true);
    expect(
      result.artifacts.some((artifact) => artifact.metadata.artifactKind === "repository_route"),
    ).toBe(true);
    expect(
      result.artifacts.some(
        (artifact) => artifact.metadata.artifactKind === "repository_source_summary",
      ),
    ).toBe(true);
    const fileTree = result.artifacts.find(
      (artifact) => artifact.metadata.artifactKind === "repository_file_tree",
    );
    expect(fileTree?.body).not.toContain(".env");
    expect(fileTree?.body).not.toContain("node_modules");
    expect(fileTree?.body).not.toContain("logo.png");
  });

  it("creates a generated repo overview when README is missing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);

        if (url.endsWith("/repos/acme/app")) {
          return jsonResponse({
            full_name: "acme/app",
            private: false,
            visibility: "public",
            default_branch: "main",
          });
        }

        if (url.includes("/git/trees/main")) {
          return jsonResponse({
            tree: [
              { path: "package.json", type: "blob", size: 300 },
              { path: "src/app/page.tsx", type: "blob", size: 500 },
              { path: "src/app/api/health/route.ts", type: "blob", size: 500 },
              { path: "src/components/ask-company-memory.tsx", type: "blob", size: 500 },
              { path: "prisma/schema.prisma", type: "blob", size: 500 },
            ],
          });
        }

        if (url.includes("/contents/README.md")) {
          return new Response("missing", { status: 404 });
        }

        if (url.includes("/contents/package.json")) {
          return jsonResponse({
            type: "file",
            path: "package.json",
            encoding: "base64",
            size: 300,
            html_url: "https://github.com/acme/app/blob/main/package.json",
            content: Buffer.from(
              JSON.stringify({
                name: "signalnerve",
                scripts: { test: "vitest run", build: "next build" },
                dependencies: { next: "15.5.18", react: "19.0.0", openai: "latest" },
                devDependencies: { vitest: "latest" },
              }),
            ).toString("base64"),
          });
        }

        if (url.includes("/contents/prisma/schema.prisma")) {
          return jsonResponse({
            type: "file",
            path: "prisma/schema.prisma",
            encoding: "base64",
            size: 300,
            html_url: "https://github.com/acme/app/blob/main/prisma/schema.prisma",
            content: Buffer.from('datasource db { provider = "postgresql" }').toString("base64"),
          });
        }

        if (url.includes("/repos/acme/app/issues")) {
          return jsonResponse([]);
        }

        return new Response("missing", { status: 404 });
      }),
    );

    const adapter = new GitHubIntegrationAdapter();
    const result = await adapter.sync({
      id: "connection_github",
      organizationId: "org_1",
      sourceType: "GITHUB",
      displayName: "GitHub",
      config: {
        token: "test-token",
        repositories: ["acme/app"],
        syncScope: {
          includeIssues: false,
          includePullRequests: false,
          includeReadme: true,
          includeFileTree: true,
          includeKeyFiles: true,
          includeAppSourceSummaries: true,
        },
      },
    });

    const overview = result.artifacts.find(
      (artifact) => artifact.metadata.artifactKind === "repository_generated_overview",
    );

    expect(overview?.body).toContain("Generated repository overview");
    expect(overview?.body).toContain("Main framework/library: Next.js");
    expect(overview?.metadata.dataMode).toBe("real");
    expect(overview?.metadata.sourceProvider).toBe("github");
    expect(overview?.metadata.repository).toBe("acme/app");
    expect(overview?.metadata.sourceArtifactIds).toEqual(
      expect.arrayContaining([expect.stringContaining("org_1_github_")]),
    );
    expect(overview?.metadata.filePathsUsed).toEqual(
      expect.arrayContaining(["package.json", "src/app/page.tsx"]),
    );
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

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
