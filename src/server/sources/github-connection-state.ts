import type {
  AuthenticatedUser,
  SourceArtifact,
  SourceConnectionView,
} from "@/types/company-brain";
import { prisma } from "@/server/db/prisma";
import { listArtifactsForUser, listConnections } from "@/server/memory/store";

export type GitHubSourceState = {
  connected: boolean;
  activeRepo?: string;
  owner?: string;
  repo?: string;
  lastSyncedAt?: string;
  artifactCount: number;
  repoOverviewReady: boolean;
  syncScope: Record<string, unknown>;
  tokenConfigured: boolean;
  status: SourceConnectionView["status"];
  lastError?: string;
};

export async function getGitHubSourceState(
  user: AuthenticatedUser,
  preloadedConnections?: SourceConnectionView[],
  preloadedArtifacts?: SourceArtifact[],
): Promise<GitHubSourceState> {
  const [connections, artifacts] = await Promise.all([
    preloadedConnections ? Promise.resolve(preloadedConnections) : listConnections(user),
    preloadedArtifacts ? Promise.resolve(preloadedArtifacts) : listArtifactsForUser(user),
  ]);
  const connection = connections.find((item) => item.sourceType === "GITHUB");
  const realArtifacts = artifacts.filter(isRealGitHubArtifact);
  const inferredRepo = inferRepoFromArtifacts(realArtifacts);
  const activeRepo = explicitRepo(connection) ?? inferredRepo;

  if (connection && inferredRepo && !explicitRepo(connection)) {
    await repairGitHubConnectionMetadata(user, connection, inferredRepo);
  }

  const [owner, repo] = activeRepo?.split("/") ?? [];
  const repoArtifacts = activeRepo
    ? realArtifacts.filter((artifact) => artifact.metadata.repository === activeRepo)
    : realArtifacts;
  const tokenConfigured = Boolean(connection?.metadata.hasToken || connection?.metadata.token);

  return {
    connected: Boolean(activeRepo && (connection?.status === "ACTIVE" || realArtifacts.length > 0)),
    activeRepo,
    owner,
    repo,
    lastSyncedAt: connection?.lastSyncedAt ?? latestSyncedAt(realArtifacts),
    artifactCount: repoArtifacts.length,
    repoOverviewReady: repoOverviewReady(repoArtifacts),
    syncScope: isRecord(connection?.metadata.syncScope) ? connection.metadata.syncScope : {},
    tokenConfigured,
    status: connection?.status ?? "DISCONNECTED",
    lastError: connection?.lastError,
  };
}

export function attachGitHubStateToConnections(
  connections: SourceConnectionView[],
  github: GitHubSourceState,
): SourceConnectionView[] {
  return connections.map((connection) =>
    connection.sourceType === "GITHUB"
      ? {
          ...connection,
          status: github.connected ? "ACTIVE" : connection.status,
          lastSyncedAt: connection.lastSyncedAt ?? github.lastSyncedAt,
          artifactCount: github.artifactCount || connection.artifactCount,
          metadata: {
            ...connection.metadata,
            activeRepo: github.activeRepo,
            repository: github.activeRepo,
            repositories: github.activeRepo ? [github.activeRepo] : [],
            owner: github.owner,
            repo: github.repo,
            connected: github.connected,
            repoOverviewReady: github.repoOverviewReady,
            tokenConfigured: github.tokenConfigured,
            hasToken: github.tokenConfigured,
            syncScope: github.syncScope,
          },
          integrationMode: github.connected ? "real-ready" : connection.integrationMode,
        }
      : connection,
  );
}

async function repairGitHubConnectionMetadata(
  user: AuthenticatedUser,
  connection: SourceConnectionView,
  repository: string,
) {
  if (process.env.MEMORY_REPOSITORY === "file") {
    return;
  }

  const storedConnection = await prisma.sourceConnection.findFirst({
    where: {
      id: connection.id,
      organizationId: user.organizationId,
      provider: "GITHUB",
    },
  });
  const config = isRecord(storedConnection?.config) ? storedConnection.config : {};
  await prisma.sourceConnection.updateMany({
    where: {
      id: connection.id,
      organizationId: user.organizationId,
      provider: "GITHUB",
    },
    data: {
      status: "ACTIVE",
      externalId: repository,
      config: {
        ...config,
        mode: config.mode ?? "real-ready",
        repository,
        activeRepo: repository,
        repositories: [repository],
        hasToken: Boolean(config.hasToken || config.token),
        repairedActiveRepoAt: new Date().toISOString(),
      },
    },
  });
}

function explicitRepo(connection?: SourceConnectionView): string | undefined {
  const metadata = connection?.metadata ?? {};
  return (
    firstString(metadata.activeRepo) ??
    firstString(metadata.repository) ??
    firstString(metadata.externalId) ??
    firstString(metadata.repositories)
  );
}

function inferRepoFromArtifacts(artifacts: SourceArtifact[]): string | undefined {
  const latest = [...artifacts]
    .filter((artifact) => typeof artifact.metadata.repository === "string")
    .sort(
      (left, right) =>
        Date.parse(right.syncedAt ?? right.updatedAt) - Date.parse(left.syncedAt ?? left.updatedAt),
    )
    .at(0);

  return typeof latest?.metadata.repository === "string" ? latest.metadata.repository : undefined;
}

function repoOverviewReady(artifacts: SourceArtifact[]): boolean {
  const kinds = new Set(artifacts.map((artifact) => String(artifact.metadata.artifactKind ?? "")));
  return (
    kinds.has("repository_generated_overview") ||
    kinds.has("repository_readme") ||
    (kinds.has("repository_package") &&
      kinds.has("repository_file_tree") &&
      (kinds.has("repository_route") || kinds.has("repository_source_summary")))
  );
}

function latestSyncedAt(artifacts: SourceArtifact[]): string | undefined {
  return [...artifacts]
    .map((artifact) => artifact.syncedAt ?? artifact.updatedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
}

function isRealGitHubArtifact(artifact: SourceArtifact): boolean {
  return (
    artifact.sourceType === "GITHUB" &&
    (artifact.metadata.dataMode === "real" || artifact.metadata.integrationMode === "real")
  );
}

function firstString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return value.find((item): item is string => typeof item === "string" && item.length > 0);
  }

  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
