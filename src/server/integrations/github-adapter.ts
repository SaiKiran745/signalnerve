import crypto from "node:crypto";
import type { ArtifactKind, SourceArtifact } from "@/types/company-brain";
import type { IntegrationAdapter, IntegrationConnection, RawSourceArtifact } from "./adapter";

export type GitHubSyncScope = {
  includeIssues?: boolean;
  includePullRequests?: boolean;
  includeComments?: boolean;
  includeReadme?: boolean;
  includeFileTree?: boolean;
  includeKeyFiles?: boolean;
  includeAppSourceSummaries?: boolean;
  includeClosed?: boolean;
  dateFrom?: string;
  dateTo?: string;
  maxItems?: number;
};

export type GitHubConfig = {
  token?: string;
  repositories?: string[];
  apiBaseUrl?: string;
  mode?: "demo" | "real-ready" | "real";
  syncScope?: GitHubSyncScope;
};

type GitHubIssueOrPullRequest = {
  id: number;
  number: number;
  title: string;
  body?: string | null;
  html_url: string;
  state: string;
  user?: { login?: string } | null;
  assignees?: Array<{ login?: string } | null>;
  created_at: string;
  updated_at: string;
  closed_at?: string | null;
  pull_request?: { url: string };
  labels?: Array<string | { name?: string }>;
  repository?: string;
  repositoryMetadata?: GitHubRepositoryMetadata;
  comments?: number;
  commentsText?: string;
};

type GitHubRepositoryMetadata = {
  fullName: string;
  private: boolean;
  visibility?: string;
  defaultBranch?: string;
  openIssuesCount?: number;
};

type GitHubTreeItem = {
  path: string;
  type: "blob" | "tree" | string;
  size?: number;
  sha?: string;
};

type GitHubRepositoryContentArtifact = {
  artifactType:
    | "repository_generated_overview"
    | "repository_readme"
    | "repository_file_tree"
    | "repository_package"
    | "repository_config"
    | "repository_route"
    | "repository_source_summary";
  repository: string;
  repositoryMetadata: GitHubRepositoryMetadata;
  title: string;
  path: string;
  body: string;
  html_url: string;
  created_at: string;
  updated_at: string;
  metadata?: Record<string, unknown>;
  author?: string;
};

export class GitHubIntegrationAdapter implements IntegrationAdapter {
  readonly sourceType = "GITHUB" as const;

  async connect(connection: IntegrationConnection): Promise<IntegrationConnection> {
    return {
      ...connection,
      config: {
        ...connection.config,
        mode: this.config(connection).token ? "real-ready" : "demo",
      },
    };
  }

  async fetchArtifacts(connection: IntegrationConnection): Promise<RawSourceArtifact[]> {
    const config = this.config(connection);

    if (!config.token || !config.repositories?.length) {
      return [];
    }

    const baseUrl = config.apiBaseUrl ?? "https://api.github.com";
    const scope = normalizeScope(config.syncScope);
    const artifacts: RawSourceArtifact[] = [];

    for (const repository of config.repositories) {
      const repositoryMetadata = await this.fetchRepositoryMetadata(config, repository);
      artifacts.push(
        ...(await this.fetchRepositoryContentArtifacts(
          config,
          repository,
          repositoryMetadata,
          scope,
        )),
      );
      const response = await fetch(
        `${baseUrl}/repos/${repository}/issues?state=${scope.includeClosed ? "all" : "open"}&per_page=${scope.maxItems}`,
        { headers: githubHeaders(config.token) },
      );

      if (!response.ok) {
        throw new Error(await githubErrorMessage(response, repository, "sync"));
      }

      const items = (await response.json()) as GitHubIssueOrPullRequest[];
      const filteredItems = items.filter((item) => isInScope(item, scope));
      const withComments = await Promise.all(
        filteredItems.slice(0, scope.maxItems).map(async (item) => ({
          ...item,
          repository,
          repositoryMetadata,
          commentsText: await this.fetchCommentsText(config, repository, item.number, scope),
        })),
      );
      artifacts.push(...withComments);
    }

    return artifacts;
  }

  async normalizeArtifact(
    rawArtifact: RawSourceArtifact,
    connection: IntegrationConnection,
  ): Promise<SourceArtifact> {
    if (isRepositoryContentArtifact(rawArtifact)) {
      return this.normalizeRepositoryContentArtifact(rawArtifact, connection);
    }

    const item = rawArtifact as GitHubIssueOrPullRequest;
    const repository = item.repository ?? parseRepositoryFromUrl(item.html_url);
    const kind: ArtifactKind = item.pull_request ? "PULL_REQUEST" : "ISSUE";
    const externalId = `${repository}#${item.number}`;
    const labels = (item.labels ?? []).map((label) =>
      typeof label === "string" ? label : (label.name ?? "unknown"),
    );
    const assignees = (item.assignees ?? [])
      .map((assignee) => assignee?.login)
      .filter((login): login is string => Boolean(login));
    const linkedReferences = extractLinkedReferences(
      `${item.title}\n${item.body ?? ""}\n${item.commentsText ?? ""}`,
    );
    const commentsText =
      typeof item.commentsText === "string" && item.commentsText.length > 0
        ? `\n\nComments:\n${item.commentsText}`
        : "";

    return {
      id: stableGitHubArtifactId(connection.organizationId, externalId),
      organizationId: connection.organizationId,
      sourceConnectionId: connection.id,
      sourceType: "GITHUB",
      externalId,
      title: item.title,
      body: [
        `${kind === "PULL_REQUEST" ? "Pull request" : "Issue"} #${item.number} in ${repository}`,
        `State: ${item.state}`,
        labels.length ? `Labels: ${labels.join(", ")}` : "Labels: none",
        assignees.length ? `Assignees: ${assignees.join(", ")}` : "Assignees: none",
        item.closed_at ? `Closed: ${item.closed_at}` : "",
        `${item.body?.trim() || "No description provided."}${commentsText}`,
      ].join("\n"),
      author: item.user?.login ?? "deleted-user",
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      url: item.html_url,
      kind,
      metadata: {
        dataMode: this.config(connection).token ? "real" : "demo",
        sourceProvider: "github",
        artifactKind: kind === "PULL_REQUEST" ? "pull_request" : "issue",
        repository,
        repoOwner: repository.split("/")[0] ?? "",
        repoName: repository.split("/")[1] ?? "",
        number: item.number,
        state: item.state,
        author: item.user?.login ?? "deleted-user",
        labels,
        assignees,
        closedAt: item.closed_at ?? null,
        isPullRequest: kind === "PULL_REQUEST",
        commentsIncluded: Boolean(commentsText),
        linkedReferences,
        repositoryMetadata: item.repositoryMetadata,
        integrationMode: this.config(connection).token ? "real" : "real-ready",
      },
      permissions: {
        visibility: "organization",
        allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
        allowedUserIds: [],
      },
      ingestionStatus: "pending",
      confidence: "high",
    };
  }

  async sync(connection: IntegrationConnection) {
    const connected = await this.connect(connection);
    const rawArtifacts = await this.fetchArtifacts(connected);
    const artifacts = await Promise.all(
      rawArtifacts.map((artifact) => this.normalizeArtifact(artifact, connected)),
    );

    return {
      connectionId: connection.id,
      artifacts,
      fetchedAt: new Date().toISOString(),
    };
  }

  async disconnect(_connection: IntegrationConnection): Promise<void> {
    return;
  }

  async testConnection(connection: IntegrationConnection): Promise<{
    ok: boolean;
    repositoryCount: number;
    message: string;
    repositories?: GitHubRepositoryMetadata[];
  }> {
    const config = this.config(connection);

    if (!config.token || !config.repositories?.length) {
      return { ok: false, repositoryCount: 0, message: "Missing token or repository." };
    }

    const baseUrl = config.apiBaseUrl ?? "https://api.github.com";

    const repositories: GitHubRepositoryMetadata[] = [];

    for (const repository of config.repositories) {
      const response = await fetch(`${baseUrl}/repos/${repository}`, {
        headers: githubHeaders(config.token),
      });

      if (!response.ok) {
        return {
          ok: false,
          repositoryCount: 0,
          message: await githubErrorMessage(response, repository, "connection test"),
        };
      }

      repositories.push(repositoryMetadataFromResponse(await response.json(), repository));
    }

    return {
      ok: true,
      repositoryCount: config.repositories.length,
      message: `Connected ${config.repositories.length} GitHub repo.`,
      repositories,
    };
  }

  private config(connection: IntegrationConnection): GitHubConfig {
    return connection.config as GitHubConfig;
  }

  private async fetchCommentsText(
    config: GitHubConfig,
    repository: string,
    issueNumber: number,
    scope = normalizeScope(config.syncScope),
  ): Promise<string> {
    if (!scope.includeComments || !config.token) {
      return "";
    }

    const baseUrl = config.apiBaseUrl ?? "https://api.github.com";
    const response = await fetch(
      `${baseUrl}/repos/${repository}/issues/${issueNumber}/comments?per_page=20`,
      { headers: githubHeaders(config.token) },
    );

    if (!response.ok) {
      return "";
    }

    const comments = (await response.json()) as Array<{
      user?: { login?: string };
      body?: string;
      created_at?: string;
    }>;

    return comments
      .map(
        (comment) => `${comment.user?.login ?? "unknown"} (${comment.created_at}): ${comment.body}`,
      )
      .join("\n");
  }

  private async fetchRepositoryMetadata(
    config: GitHubConfig,
    repository: string,
  ): Promise<GitHubRepositoryMetadata> {
    const baseUrl = config.apiBaseUrl ?? "https://api.github.com";
    const response = await fetch(`${baseUrl}/repos/${repository}`, {
      headers: githubHeaders(config.token),
    });

    if (!response.ok) {
      throw new Error(await githubErrorMessage(response, repository, "repository metadata"));
    }

    return repositoryMetadataFromResponse(await response.json(), repository);
  }

  private async fetchRepositoryContentArtifacts(
    config: GitHubConfig,
    repository: string,
    repositoryMetadata: GitHubRepositoryMetadata,
    scope: Required<GitHubSyncScope>,
  ): Promise<GitHubRepositoryContentArtifact[]> {
    const artifacts: GitHubRepositoryContentArtifact[] = [];
    const fetchedAt = new Date().toISOString();
    const tree = await this.fetchRepositoryTree(config, repository, repositoryMetadata);

    let readme: GitHubRepositoryContentArtifact | undefined;

    if (scope.includeReadme) {
      readme = await this.fetchReadmeArtifact(config, repository, repositoryMetadata, fetchedAt);
      if (readme) {
        artifacts.push(readme);
      }
    }

    if (scope.includeFileTree && tree.length > 0) {
      artifacts.push(buildFileTreeArtifact(repository, repositoryMetadata, tree, fetchedAt));
    }

    if (scope.includeKeyFiles) {
      artifacts.push(
        ...(await this.fetchKeyFileArtifacts(config, repository, repositoryMetadata, fetchedAt)),
      );
    }

    if (scope.includeAppSourceSummaries && tree.length > 0) {
      artifacts.push(
        ...buildSourceSummaryArtifacts(repository, repositoryMetadata, tree, fetchedAt),
      );
    }

    if (!readme) {
      const overview = await buildGeneratedOverviewArtifact(
        repository,
        repositoryMetadata,
        artifacts,
        tree,
        fetchedAt,
      );
      if (overview) {
        artifacts.unshift(overview);
      }
    }

    return artifacts;
  }

  private async fetchReadmeArtifact(
    config: GitHubConfig,
    repository: string,
    repositoryMetadata: GitHubRepositoryMetadata,
    fetchedAt: string,
  ): Promise<GitHubRepositoryContentArtifact | undefined> {
    const file = await this.fetchContentFile(config, repository, "README.md", repositoryMetadata);

    if (!file) {
      return undefined;
    }

    return {
      artifactType: "repository_readme",
      repository,
      repositoryMetadata,
      title: `README for ${repository}`,
      path: file.path,
      body: [
        "Repository README",
        `Repository: ${repository}`,
        `Path: ${file.path}`,
        "",
        file.content,
      ].join("\n"),
      html_url: file.htmlUrl,
      created_at: fetchedAt,
      updated_at: fetchedAt,
      metadata: { size: file.size },
    };
  }

  private async fetchKeyFileArtifacts(
    config: GitHubConfig,
    repository: string,
    repositoryMetadata: GitHubRepositoryMetadata,
    fetchedAt: string,
  ): Promise<GitHubRepositoryContentArtifact[]> {
    const artifacts: GitHubRepositoryContentArtifact[] = [];
    const keyPaths = [
      "package.json",
      "next.config.js",
      "next.config.mjs",
      "next.config.ts",
      "prisma/schema.prisma",
      "tsconfig.json",
    ];

    for (const path of keyPaths) {
      const file = await this.fetchContentFile(config, repository, path, repositoryMetadata);
      if (!file) {
        continue;
      }

      artifacts.push({
        artifactType: path === "package.json" ? "repository_package" : "repository_config",
        repository,
        repositoryMetadata,
        title: `${path} in ${repository}`,
        path: file.path,
        body: [
          `Repository project file`,
          `Repository: ${repository}`,
          `Path: ${file.path}`,
          "",
          summarizeKeyFile(file.path, file.content),
        ].join("\n"),
        html_url: file.htmlUrl,
        created_at: fetchedAt,
        updated_at: fetchedAt,
        metadata: { size: file.size },
      });
    }

    return artifacts;
  }

  private async fetchContentFile(
    config: GitHubConfig,
    repository: string,
    filePath: string,
    repositoryMetadata: GitHubRepositoryMetadata,
  ): Promise<{ path: string; content: string; htmlUrl: string; size: number } | undefined> {
    if (!config.token || !isSafeContentPath(filePath)) {
      return undefined;
    }

    const baseUrl = config.apiBaseUrl ?? "https://api.github.com";
    const response = await fetch(
      `${baseUrl}/repos/${repository}/contents/${encodeURIComponentPath(filePath)}?ref=${repositoryMetadata.defaultBranch ?? "HEAD"}`,
      { headers: githubHeaders(config.token) },
    );

    if (response.status === 404) {
      return undefined;
    }

    if (!response.ok) {
      throw new Error(
        await githubErrorMessage(response, repository, `content fetch for ${filePath}`),
      );
    }

    const data = (await response.json()) as {
      path?: string;
      content?: string;
      encoding?: string;
      html_url?: string;
      size?: number;
      type?: string;
    };

    if (data.type !== "file" || data.encoding !== "base64" || typeof data.content !== "string") {
      return undefined;
    }

    const size = Number(data.size ?? 0);
    if (size > maxContentFileSize() || isBinaryOrUnsafeFile(data.path ?? filePath)) {
      return undefined;
    }

    const content = Buffer.from(data.content.replace(/\s/g, ""), "base64").toString("utf8");
    if (looksBinary(content)) {
      return undefined;
    }

    return {
      path: data.path ?? filePath,
      content,
      htmlUrl:
        data.html_url ??
        `https://github.com/${repository}/blob/${repositoryMetadata.defaultBranch ?? "main"}/${filePath}`,
      size,
    };
  }

  private async fetchRepositoryTree(
    config: GitHubConfig,
    repository: string,
    repositoryMetadata: GitHubRepositoryMetadata,
  ): Promise<GitHubTreeItem[]> {
    if (!config.token) {
      return [];
    }

    const baseUrl = config.apiBaseUrl ?? "https://api.github.com";
    const response = await fetch(
      `${baseUrl}/repos/${repository}/git/trees/${repositoryMetadata.defaultBranch ?? "HEAD"}?recursive=1`,
      { headers: githubHeaders(config.token) },
    );

    if (response.status === 404) {
      return [];
    }

    if (!response.ok) {
      throw new Error(await githubErrorMessage(response, repository, "file tree"));
    }

    const data = (await response.json()) as { tree?: GitHubTreeItem[] };
    return (data.tree ?? [])
      .filter((item) => item.path && isSafeTreePath(item.path))
      .slice(0, maxTreeItems());
  }

  private normalizeRepositoryContentArtifact(
    item: GitHubRepositoryContentArtifact,
    connection: IntegrationConnection,
  ): SourceArtifact {
    const externalId = `${item.repository}:${item.artifactType}:${item.path}`;

    return {
      id: stableGitHubArtifactId(connection.organizationId, externalId),
      organizationId: connection.organizationId,
      sourceConnectionId: connection.id,
      sourceType: "GITHUB",
      externalId,
      title: item.title,
      body: item.body,
      author: item.author ?? "github",
      createdAt: item.created_at,
      updatedAt: item.updated_at,
      url: item.html_url,
      kind: "DOCUMENT",
      metadata: {
        dataMode: this.config(connection).token ? "real" : "demo",
        sourceProvider: "github",
        artifactKind: item.artifactType,
        repository: item.repository,
        repoOwner: item.repository.split("/")[0] ?? "",
        repoName: item.repository.split("/")[1] ?? "",
        path: item.path,
        repositoryMetadata: item.repositoryMetadata,
        integrationMode: this.config(connection).token ? "real" : "real-ready",
        ...(item.metadata ?? {}),
        ...(item.artifactType === "repository_generated_overview"
          ? {
              sourceArtifactIds: Array.isArray(item.metadata?.sourceExternalIds)
                ? item.metadata.sourceExternalIds
                    .filter((id): id is string => typeof id === "string")
                    .map((externalId) =>
                      stableGitHubArtifactId(connection.organizationId, externalId),
                    )
                : [],
            }
          : {}),
      },
      permissions: {
        visibility: "organization",
        allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
        allowedUserIds: [],
      },
      ingestionStatus: "pending",
      confidence: "high",
    };
  }
}

export function stableGitHubArtifactId(organizationId: string, externalId: string): string {
  const digest = crypto.createHash("sha1").update(externalId).digest("hex").slice(0, 16);
  return `${organizationId}_github_${digest}`;
}

function parseRepositoryFromUrl(url: string): string {
  const match = url.match(/github\.com\/([^/]+\/[^/]+)\//);
  return match?.[1] ?? "unknown/repository";
}

function githubHeaders(token: string | undefined): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function normalizeScope(scope?: GitHubSyncScope): Required<GitHubSyncScope> {
  const envLimit = Number(process.env.GITHUB_INITIAL_SYNC_LIMIT ?? 50);
  const maxItems = Math.max(1, Math.min(Number(scope?.maxItems ?? envLimit), 100));

  return {
    includeIssues: scope?.includeIssues ?? true,
    includePullRequests: scope?.includePullRequests ?? true,
    includeComments: scope?.includeComments ?? false,
    includeReadme: scope?.includeReadme ?? true,
    includeFileTree: scope?.includeFileTree ?? true,
    includeKeyFiles: scope?.includeKeyFiles ?? true,
    includeAppSourceSummaries: scope?.includeAppSourceSummaries ?? true,
    includeClosed: scope?.includeClosed ?? false,
    dateFrom: scope?.dateFrom ?? "",
    dateTo: scope?.dateTo ?? "",
    maxItems,
  };
}

function isInScope(item: GitHubIssueOrPullRequest, scope: Required<GitHubSyncScope>): boolean {
  const isPullRequest = Boolean(item.pull_request);

  if (isPullRequest && !scope.includePullRequests) return false;
  if (!isPullRequest && !scope.includeIssues) return false;

  const updatedAt = new Date(item.updated_at).getTime();
  if (scope.dateFrom && updatedAt < new Date(scope.dateFrom).getTime()) return false;
  if (scope.dateTo && updatedAt > new Date(scope.dateTo).getTime()) return false;

  return true;
}

function repositoryMetadataFromResponse(
  value: unknown,
  fallbackFullName: string,
): GitHubRepositoryMetadata {
  const data = value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  return {
    fullName: typeof data.full_name === "string" ? data.full_name : fallbackFullName,
    private: data.private === true,
    visibility: typeof data.visibility === "string" ? data.visibility : undefined,
    defaultBranch: typeof data.default_branch === "string" ? data.default_branch : undefined,
    openIssuesCount:
      typeof data.open_issues_count === "number" ? data.open_issues_count : undefined,
  };
}

async function githubErrorMessage(
  response: Response,
  repository: string,
  operation: string,
): Promise<string> {
  const text = await response.text();
  const detail = text.length > 0 ? ` ${text.slice(0, 180)}` : "";
  const prefix = `GitHub ${operation} failed for ${repository}: ${response.status}`;

  if (response.status === 401) {
    return `${prefix}. The token is missing, malformed, expired, or unauthorized.${detail}`;
  }

  if (response.status === 403) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    if (remaining === "0") {
      return `${prefix}. GitHub rate limit reached; retry after the reset window.${detail}`;
    }
    return `${prefix}. The token lacks read access for this repository.${detail}`;
  }

  if (response.status === 404) {
    return `${prefix}. Repository not found or token does not have access.${detail}`;
  }

  if (response.status === 429) {
    return `${prefix}. GitHub rate limited this request.${detail}`;
  }

  return `${prefix}.${detail}`;
}

function extractLinkedReferences(text: string): number[] {
  const matches = Array.from(text.matchAll(/(?:#|issues\/|pull\/)(\d+)/gi));
  return Array.from(new Set(matches.map((match) => Number(match[1])).filter(Boolean)));
}

function isRepositoryContentArtifact(
  value: RawSourceArtifact,
): value is GitHubRepositoryContentArtifact {
  return (
    typeof value.artifactType === "string" &&
    [
      "repository_readme",
      "repository_generated_overview",
      "repository_file_tree",
      "repository_package",
      "repository_config",
      "repository_route",
      "repository_source_summary",
    ].includes(value.artifactType)
  );
}

function buildFileTreeArtifact(
  repository: string,
  repositoryMetadata: GitHubRepositoryMetadata,
  tree: GitHubTreeItem[],
  fetchedAt: string,
): GitHubRepositoryContentArtifact {
  const topLevel = tree
    .filter((item) => !item.path.includes("/"))
    .map((item) => `${item.type === "tree" ? "directory" : "file"}: ${item.path}`)
    .slice(0, 80);
  const notablePaths = tree
    .filter((item) => item.type === "blob")
    .map((item) => item.path)
    .filter(isImportantOverviewPath)
    .slice(0, 120);

  return {
    artifactType: "repository_file_tree",
    repository,
    repositoryMetadata,
    title: `Top-level file tree for ${repository}`,
    path: "/",
    body: [
      "Repository file tree",
      `Repository: ${repository}`,
      "",
      "Top-level entries:",
      ...topLevel,
      "",
      "Important paths:",
      ...notablePaths,
    ].join("\n"),
    html_url: `https://github.com/${repository}/tree/${repositoryMetadata.defaultBranch ?? "main"}`,
    created_at: fetchedAt,
    updated_at: fetchedAt,
    metadata: {
      topLevelCount: topLevel.length,
      importantPathCount: notablePaths.length,
      totalVisiblePathCount: tree.length,
    },
  };
}

async function buildGeneratedOverviewArtifact(
  repository: string,
  repositoryMetadata: GitHubRepositoryMetadata,
  artifacts: GitHubRepositoryContentArtifact[],
  tree: GitHubTreeItem[],
  fetchedAt: string,
): Promise<GitHubRepositoryContentArtifact | undefined> {
  const structuralArtifacts = artifacts.filter((artifact) =>
    [
      "repository_package",
      "repository_file_tree",
      "repository_config",
      "repository_route",
      "repository_source_summary",
    ].includes(artifact.artifactType),
  );

  if (structuralArtifacts.length === 0 && tree.length === 0) {
    return undefined;
  }

  const packageArtifact = structuralArtifacts.find(
    (artifact) => artifact.artifactType === "repository_package",
  );
  const configArtifacts = structuralArtifacts.filter(
    (artifact) => artifact.artifactType === "repository_config",
  );
  const routeArtifact = structuralArtifacts.find(
    (artifact) => artifact.artifactType === "repository_route",
  );
  const sourceSummaryArtifact = structuralArtifacts.find(
    (artifact) => artifact.artifactType === "repository_source_summary",
  );
  const paths = tree
    .filter((item) => item.type === "blob")
    .map((item) => item.path)
    .filter(isImportantOverviewPath)
    .slice(0, 80);
  const framework = detectFramework(`${packageArtifact?.body ?? ""}\n${paths.join("\n")}`);
  const backendLayer = detectBackendLayer(`${configArtifacts.map((item) => item.body).join("\n")}`);
  const integrations = detectIntegrations(`${packageArtifact?.body ?? ""}\n${paths.join("\n")}`);
  const testTools = detectTestTools(`${packageArtifact?.body ?? ""}\n${paths.join("\n")}`);
  const sourceExternalIds = structuralArtifacts.map((artifact) =>
    contentExternalId(repository, artifact.artifactType, artifact.path),
  );

  const deterministicBody = [
    "Generated repository overview",
    `Repository: ${repository}`,
    `Generated at: ${fetchedAt}`,
    `Confidence: ${structuralArtifacts.length >= 3 ? "medium" : "low"}`,
    "",
    `What this repo appears to be: ${framework === "unknown" ? "A software repository inferred from file structure and project files." : `A ${framework} application or service inferred from project files.`}`,
    `Main framework/library: ${framework}`,
    `Main app areas/routes: ${routeArtifact ? compactLines(routeArtifact.body, 18).join("; ") : "No app route artifact was found."}`,
    `Backend/data layer: ${backendLayer}`,
    `Integrations detected: ${integrations.length ? integrations.join(", ") : "none detected from synced files"}`,
    `Tests/build tools: ${testTools.length ? testTools.join(", ") : "not detected from synced files"}`,
    `Source summary: ${sourceSummaryArtifact ? compactLines(sourceSummaryArtifact.body, 20).join("; ") : "No source summary artifact was found."}`,
    "",
    "Uncertainty notes:",
    "This overview is generated from synced GitHub artifacts only. It may miss behavior hidden in files that were not synced.",
    "",
    "File paths used:",
    ...paths,
  ].join("\n");
  const body = await synthesizeRepositoryOverview(repository, deterministicBody);

  return {
    artifactType: "repository_generated_overview",
    repository,
    repositoryMetadata,
    title: `Generated repository overview for ${repository}`,
    path: "__generated__/repo-overview",
    body,
    html_url: `https://github.com/${repository}/tree/${repositoryMetadata.defaultBranch ?? "main"}`,
    created_at: fetchedAt,
    updated_at: fetchedAt,
    metadata: {
      generatedAt: fetchedAt,
      confidenceLevel: structuralArtifacts.length >= 3 ? "medium" : "low",
      sourceExternalIds,
      filePathsUsed: paths,
      framework,
      backendLayer,
      integrations,
      testTools,
      readmeMissing: true,
    },
  };
}

function buildSourceSummaryArtifacts(
  repository: string,
  repositoryMetadata: GitHubRepositoryMetadata,
  tree: GitHubTreeItem[],
  fetchedAt: string,
): GitHubRepositoryContentArtifact[] {
  const artifacts: GitHubRepositoryContentArtifact[] = [];
  const appRoutes = tree
    .filter((item) => item.type === "blob")
    .map((item) => item.path)
    .filter((path) => /^(src\/)?app\/.+\/(page|route)\.(tsx|ts|jsx|js|mdx)$/.test(path))
    .slice(0, 120);
  const srcFiles = tree
    .filter((item) => item.type === "blob")
    .map((item) => item.path)
    .filter((path) => path.startsWith("src/"))
    .filter(isImportantOverviewPath)
    .slice(0, 160);

  if (appRoutes.length > 0) {
    artifacts.push({
      artifactType: "repository_route",
      repository,
      repositoryMetadata,
      title: `App routes in ${repository}`,
      path: "src/app",
      body: [
        "Application routes discovered from repository file paths",
        `Repository: ${repository}`,
        "",
        ...appRoutes.map((path) => `Route file: ${path}`),
      ].join("\n"),
      html_url: `https://github.com/${repository}/tree/${repositoryMetadata.defaultBranch ?? "main"}/src/app`,
      created_at: fetchedAt,
      updated_at: fetchedAt,
      metadata: { routeCount: appRoutes.length },
    });
  }

  if (srcFiles.length > 0) {
    artifacts.push({
      artifactType: "repository_source_summary",
      repository,
      repositoryMetadata,
      title: `Source directory summary for ${repository}`,
      path: "src",
      body: [
        "Source directory summary",
        `Repository: ${repository}`,
        "",
        ...srcFiles.map((path) => `Source file: ${path}`),
      ].join("\n"),
      html_url: `https://github.com/${repository}/tree/${repositoryMetadata.defaultBranch ?? "main"}/src`,
      created_at: fetchedAt,
      updated_at: fetchedAt,
      metadata: { sourcePathCount: srcFiles.length },
    });
  }

  return artifacts;
}

function contentExternalId(repository: string, artifactType: string, path: string): string {
  return `${repository}:${artifactType}:${path}`;
}

function compactLines(value: string, limit: number): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("Repository:"))
    .slice(0, limit);
}

function detectFramework(text: string): string {
  const normalized = text.toLowerCase();
  if (normalized.includes("next") || normalized.includes("src/app")) return "Next.js";
  if (normalized.includes("react")) return "React";
  if (normalized.includes("fastapi")) return "FastAPI";
  if (normalized.includes("express")) return "Express";
  if (normalized.includes("vite")) return "Vite";
  return "unknown";
}

function detectBackendLayer(text: string): string {
  const normalized = text.toLowerCase();
  const layers = [];
  if (normalized.includes("prisma") || normalized.includes("schema.prisma")) layers.push("Prisma");
  if (normalized.includes("postgres") || normalized.includes("postgresql")) layers.push("Postgres");
  if (normalized.includes("api/") || normalized.includes("route.ts")) layers.push("API routes");
  return layers.length ? layers.join(", ") : "not detected from synced files";
}

function detectIntegrations(text: string): string[] {
  const normalized = text.toLowerCase();
  return [
    ["github", "GitHub"],
    ["slack", "Slack"],
    ["linear", "Linear"],
    ["jira", "Jira"],
    ["notion", "Notion"],
    ["openai", "OpenAI"],
    ["anthropic", "Anthropic"],
    ["gemini", "Gemini"],
  ]
    .filter(([needle]) => normalized.includes(needle))
    .map(([, label]) => label);
}

function detectTestTools(text: string): string[] {
  const normalized = text.toLowerCase();
  return [
    ["vitest", "Vitest"],
    ["jest", "Jest"],
    ["playwright", "Playwright"],
    ["eslint", "ESLint"],
    ["prettier", "Prettier"],
    ["next build", "Next.js build"],
  ]
    .filter(([needle]) => normalized.includes(needle))
    .map(([, label]) => label);
}

async function synthesizeRepositoryOverview(
  repository: string,
  deterministicBody: string,
): Promise<string> {
  if (process.env.AI_PROVIDER !== "openai" || !process.env.OPENAI_API_KEY) {
    return deterministicBody;
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4o-mini",
        temperature: 0.1,
        messages: [
          {
            role: "system",
            content:
              "Generate a concise repository overview only from the provided GitHub structure evidence. Preserve uncertainty. Do not invent files, integrations, routes, dependencies, or behavior.",
          },
          {
            role: "user",
            content: [
              `Repository: ${repository}`,
              deterministicBody,
              "",
              "Return a structured overview with: what the repo appears to be, main framework/library, app areas/routes, backend/data layer, integrations, tests/build tools, uncertainty notes, and file paths used.",
            ].join("\n"),
          },
        ],
      }),
    });

    if (!response.ok) {
      return deterministicBody;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    return content ? `Generated repository overview\n${content}` : deterministicBody;
  } catch {
    return deterministicBody;
  }
}

function summarizeKeyFile(filePath: string, content: string): string {
  if (filePath === "package.json") {
    try {
      const packageJson = JSON.parse(content) as {
        name?: string;
        version?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        scripts?: Record<string, string>;
      };
      const dependencies = Object.keys(packageJson.dependencies ?? {}).slice(0, 30);
      const devDependencies = Object.keys(packageJson.devDependencies ?? {}).slice(0, 30);
      const scripts = Object.entries(packageJson.scripts ?? {})
        .slice(0, 20)
        .map(([name, command]) => `${name}: ${command}`);

      return [
        `Package name: ${packageJson.name ?? "unknown"}`,
        packageJson.version ? `Version: ${packageJson.version}` : "",
        dependencies.length
          ? `Dependencies: ${dependencies.join(", ")}`
          : "Dependencies: none listed",
        devDependencies.length
          ? `Development dependencies: ${devDependencies.join(", ")}`
          : "Development dependencies: none listed",
        scripts.length ? `Scripts:\n${scripts.join("\n")}` : "Scripts: none listed",
      ]
        .filter(Boolean)
        .join("\n");
    } catch {
      return content.slice(0, maxContentFileSize());
    }
  }

  return content.slice(0, maxContentFileSize());
}

function isImportantOverviewPath(path: string): boolean {
  return (
    /^(src\/|app\/|pages\/|prisma\/|components\/|server\/|lib\/|api\/)/.test(path) ||
    /(^|\/)(package\.json|next\.config\.(js|mjs|ts)|tsconfig\.json|schema\.prisma|README\.md)$/i.test(
      path,
    )
  );
}

function isSafeTreePath(path: string): boolean {
  return !isExcludedPath(path) && !isBinaryOrUnsafeFile(path);
}

function isSafeContentPath(path: string): boolean {
  return !isExcludedPath(path) && !isBinaryOrUnsafeFile(path);
}

function isExcludedPath(path: string): boolean {
  const normalized = path.toLowerCase();
  return (
    normalized.includes("node_modules/") ||
    normalized.includes(".next/") ||
    normalized.includes("dist/") ||
    normalized.includes("build/") ||
    normalized.includes("coverage/") ||
    normalized.includes(".git/") ||
    /(^|\/)\.env($|\.|\/)/.test(normalized)
  );
}

function isBinaryOrUnsafeFile(path: string): boolean {
  const normalized = path.toLowerCase();
  return /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tar|tgz|woff2?|ttf|eot|mp4|mov|mp3|wav|bin)$/i.test(
    normalized,
  );
}

function looksBinary(content: string): boolean {
  return content.includes("\u0000");
}

function encodeURIComponentPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function maxTreeItems(): number {
  return Math.max(50, Math.min(Number(process.env.GITHUB_TREE_MAX_ITEMS ?? 600), 1_500));
}

function maxContentFileSize(): number {
  return Math.max(1_000, Math.min(Number(process.env.GITHUB_MAX_FILE_BYTES ?? 32_000), 96_000));
}
