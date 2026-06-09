import type {
  AuthenticatedUser,
  SourceArtifact,
  SourceConnectionView,
} from "@/types/company-brain";
import { listArtifactsForUser, listConnections } from "@/server/memory/store";

export type SlackSourceState = {
  connected: boolean;
  workspaceName?: string;
  workspaceId?: string;
  selectedChannels: string[];
  availableChannels: Array<{ id: string; name: string }>;
  lastSyncedAt?: string;
  artifactCount: number;
  messageCount: number;
  threadCount: number;
  askReady: boolean;
  syncScope: Record<string, unknown>;
  tokenConfigured: boolean;
  status: SourceConnectionView["status"];
  lastError?: string;
};

export async function getSlackSourceState(
  user: AuthenticatedUser,
  preloadedConnections?: SourceConnectionView[],
  preloadedArtifacts?: SourceArtifact[],
): Promise<SlackSourceState> {
  const [connections, artifacts] = await Promise.all([
    preloadedConnections ? Promise.resolve(preloadedConnections) : listConnections(user),
    preloadedArtifacts ? Promise.resolve(preloadedArtifacts) : listArtifactsForUser(user),
  ]);
  const connection = connections.find((item) => item.sourceType === "SLACK");
  const realArtifacts = artifacts.filter(isRealSlackArtifact);
  const selectedChannels = channelNames(connection, realArtifacts);
  const tokenConfigured = Boolean(connection?.metadata.hasToken || connection?.metadata.token);

  return {
    connected: Boolean(connection?.status === "ACTIVE" && tokenConfigured),
    workspaceName:
      firstString(connection?.metadata.workspaceName) ??
      firstString(realArtifacts.map((artifact) => artifact.metadata.workspaceName)),
    workspaceId:
      firstString(connection?.metadata.workspaceId) ??
      firstString(realArtifacts.map((artifact) => artifact.metadata.workspaceId)),
    selectedChannels,
    availableChannels: availableChannels(connection),
    lastSyncedAt: connection?.lastSyncedAt ?? latestSyncedAt(realArtifacts),
    artifactCount: realArtifacts.length,
    messageCount: realArtifacts.filter(
      (artifact) => artifact.metadata.artifactKind === "slack_message",
    ).length,
    threadCount: realArtifacts.filter(
      (artifact) => artifact.metadata.artifactKind === "slack_thread",
    ).length,
    askReady: realArtifacts.length > 0,
    syncScope: isRecord(connection?.metadata.syncScope) ? connection.metadata.syncScope : {},
    tokenConfigured,
    status: connection?.status ?? "DISCONNECTED",
    lastError: connection?.lastError,
  };
}

export function attachSlackStateToConnections(
  connections: SourceConnectionView[],
  slack: SlackSourceState,
): SourceConnectionView[] {
  return connections.map((connection) =>
    connection.sourceType === "SLACK"
      ? {
          ...connection,
          status: slack.connected ? "ACTIVE" : connection.status,
          lastSyncedAt: connection.lastSyncedAt ?? slack.lastSyncedAt,
          artifactCount: slack.artifactCount || connection.artifactCount,
          metadata: {
            ...connection.metadata,
            workspaceName: slack.workspaceName,
            workspaceId: slack.workspaceId,
            selectedChannels: slack.selectedChannels,
            availableChannels: slack.availableChannels,
            connected: slack.connected,
            askReady: slack.askReady,
            tokenConfigured: slack.tokenConfigured,
            hasToken: slack.tokenConfigured,
            syncScope: slack.syncScope,
          },
          integrationMode: slack.connected ? "real-ready" : connection.integrationMode,
        }
      : connection,
  );
}

function availableChannels(connection: SourceConnectionView | undefined) {
  const channels = connection?.metadata.availableChannels;
  if (!Array.isArray(channels)) {
    return [];
  }

  return channels
    .map((item) =>
      isRecord(item) && typeof item.id === "string" && typeof item.name === "string"
        ? { id: item.id, name: item.name }
        : undefined,
    )
    .filter((item): item is { id: string; name: string } => Boolean(item));
}

function isRealSlackArtifact(artifact: SourceArtifact): boolean {
  return (
    artifact.sourceType === "SLACK" &&
    (artifact.metadata.dataMode === "real" || artifact.metadata.integrationMode === "real")
  );
}

function channelNames(connection: SourceConnectionView | undefined, artifacts: SourceArtifact[]) {
  const configured = connection?.metadata.selectedChannels;
  if (Array.isArray(configured)) {
    return configured.filter((item): item is string => typeof item === "string" && item.length > 0);
  }

  return Array.from(
    new Set(
      artifacts
        .map((artifact) => artifact.metadata.channelName)
        .filter((item): item is string => typeof item === "string" && item.length > 0),
    ),
  );
}

function latestSyncedAt(artifacts: SourceArtifact[]): string | undefined {
  return [...artifacts]
    .map((artifact) => artifact.syncedAt ?? artifact.updatedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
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
