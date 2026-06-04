import crypto from "node:crypto";
import type { ArtifactKind, SourceArtifact } from "@/types/company-brain";
import type { IntegrationAdapter, IntegrationConnection, RawSourceArtifact } from "./adapter";

export type GitHubSyncScope = {
  includeIssues?: boolean;
  includePullRequests?: boolean;
  includeComments?: boolean;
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
