import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "@/types/company-brain";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { requireScope } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { GitHubIntegrationAdapter } from "@/server/integrations/github-adapter";
import { getConnection } from "@/server/memory/store";
import {
  encryptedTokenConfig,
  integrationSecretProductionReady,
} from "@/server/security/integration-secrets";

export type GitHubSetupInput = {
  token: string;
  repository: string;
  apiBaseUrl?: string;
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

export async function setupGitHubSource(user: AuthenticatedUser, input: GitHubSetupInput) {
  requireScope(user, "sources:write");
  if (process.env.ALLOW_REAL_GITHUB_INGESTION !== "true") {
    return {
      ok: false,
      message:
        "Real GitHub ingestion is disabled. Set ALLOW_REAL_GITHUB_INGESTION=true for a controlled local workspace.",
      repository: input.repository,
    };
  }

  if (!integrationSecretProductionReady()) {
    return {
      ok: false,
      message: "INTEGRATION_SECRET_KEY is required before connecting real sources in production.",
      repository: input.repository,
    };
  }

  const connection = await getConnection(user, "GITHUB");
  const syncScope = {
    includeIssues: input.includeIssues ?? true,
    includePullRequests: input.includePullRequests ?? true,
    includeComments: input.includeComments ?? false,
    includeReadme: input.includeReadme ?? true,
    includeFileTree: input.includeFileTree ?? true,
    includeKeyFiles: input.includeKeyFiles ?? true,
    includeAppSourceSummaries: input.includeAppSourceSummaries ?? true,
    includeClosed: input.includeClosed ?? false,
    dateFrom: input.dateFrom ?? "",
    dateTo: input.dateTo ?? "",
    maxItems: Math.max(1, Math.min(Number(input.maxItems ?? 50), 100)),
  };
  const [owner, repo] = input.repository.split("/");
  const lastConnectionTestAt = new Date().toISOString();
  const config = {
    mode: "real-ready",
    repositories: [input.repository],
    repository: input.repository,
    activeRepo: input.repository,
    owner,
    repo,
    ...encryptedTokenConfig(input.token),
    lastConnectionTestAt,
    apiBaseUrl: input.apiBaseUrl || "https://api.github.com",
    syncScope,
    maxInitialSyncSize: syncScope.maxItems,
    permissionsWarning:
      "Use a fine-grained GitHub token with read-only access to Issues and Pull Requests.",
    minimumScopes: ["Contents: read", "Issues: read", "Pull requests: read"],
  };
  const adapter = new GitHubIntegrationAdapter();
  const test = await adapter.testConnection({
    id: connection.id,
    organizationId: user.organizationId,
    sourceType: "GITHUB",
    displayName: connection.displayName,
    config: { ...config, token: input.token },
  });

  await prisma.sourceConnection.updateMany({
    where: { id: connection.id, organizationId: user.organizationId },
    data: {
      status: test.ok ? "ACTIVE" : "ERROR",
      externalId: input.repository,
      config: { ...config, lastError: test.ok ? "" : test.message },
    },
  });

  await recordAuditEvent(user, {
    action: "SOURCE_CONNECTED",
    subjectType: "SourceConnection",
    subjectId: connection.id,
    metadata: {
      sourceType: "GITHUB",
      repository: input.repository,
      ok: test.ok,
      message: test.message,
      syncScope,
      repositoryMetadata: test.repositories,
    },
  });

  return {
    ok: test.ok,
    message: test.message,
    repository: input.repository,
    owner,
    repo,
    connected: test.ok,
    activeRepo: input.repository,
    tokenConfigured: true,
    lastConnectionTestAt,
    repositoryMetadata: test.repositories,
    syncScope,
  };
}

export async function disconnectGitHubSource(user: AuthenticatedUser) {
  requireScope(user, "sources:write");
  const connection = await getConnection(user, "GITHUB");
  await prisma.sourceConnection.updateMany({
    where: { id: connection.id, organizationId: user.organizationId },
    data: {
      status: "DISCONNECTED",
      externalId: null,
      config: { mode: "demo" },
      lastSyncedAt: null,
    },
  });
  await prisma.sourceArtifact.deleteMany({
    where: { organizationId: user.organizationId, sourceType: "GITHUB" },
  });

  await recordAuditEvent(user, {
    action: "SOURCE_CONNECTED",
    subjectType: "SourceConnection",
    subjectId: connection.id,
    metadata: { sourceType: "GITHUB", disconnected: true, importedDataDeleted: true },
  });

  return { ok: true };
}

export function redactConfig(config: Record<string, unknown>): Prisma.InputJsonObject {
  return {
    ...config,
    token: config.token ? "[redacted]" : "",
    hasToken: Boolean(config.token),
  };
}
