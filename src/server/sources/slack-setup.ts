import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "@/types/company-brain";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { requireScope } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { SlackIntegrationAdapter } from "@/server/integrations/slack-adapter";
import { getConnection } from "@/server/memory/store";
import {
  encryptedTokenConfig,
  integrationSecretProductionReady,
} from "@/server/security/integration-secrets";

export type SlackSetupInput = {
  token: string;
  channelIds?: string[];
  channelNames?: string[];
  includeThreads?: boolean;
  windowDays?: number;
  dateFrom?: string;
  dateTo?: string;
  maxMessages?: number;
  apiBaseUrl?: string;
};

export async function setupSlackSource(user: AuthenticatedUser, input: SlackSetupInput) {
  requireScope(user, "sources:write");

  if (process.env.ALLOW_REAL_SLACK_INGESTION !== "true") {
    return {
      ok: false,
      message: "Real Slack ingestion is disabled. Set ALLOW_REAL_SLACK_INGESTION=true.",
    };
  }

  if (!integrationSecretProductionReady()) {
    return {
      ok: false,
      message: "INTEGRATION_SECRET_KEY is required before connecting real sources in production.",
    };
  }

  const connection = await getConnection(user, "SLACK");
  const syncScope = {
    channelIds: input.channelIds ?? [],
    channelNames: input.channelNames ?? [],
    includeThreads: input.includeThreads ?? true,
    windowDays: Math.max(1, Math.min(Number(input.windowDays ?? 7), 90)),
    dateFrom: input.dateFrom ?? "",
    dateTo: input.dateTo ?? "",
    maxMessages: Math.max(1, Math.min(Number(input.maxMessages ?? 50), 200)),
  };
  const baseConfig = {
    mode: "real-ready",
    ...encryptedTokenConfig(input.token),
    apiBaseUrl: input.apiBaseUrl || "https://slack.com/api",
    syncScope,
    selectedChannels: [...syncScope.channelNames, ...syncScope.channelIds],
    permissionsWarning:
      "Use a Slack bot token with read-only channel history permissions. SignalNerve will not post to Slack.",
    minimumScopes: ["channels:read", "channels:history", "team:read"],
    lastConnectionTestAt: new Date().toISOString(),
  };
  const adapter = new SlackIntegrationAdapter();
  const test = await adapter.testConnection({
    id: connection.id,
    organizationId: user.organizationId,
    sourceType: "SLACK",
    displayName: connection.displayName,
    config: { ...baseConfig, token: input.token },
  });
  const workspaceName = test.workspace?.name ?? "";
  const workspaceId = test.workspace?.id ?? "";
  const config = {
    ...baseConfig,
    workspaceName,
    workspaceId,
    availableChannels: test.channels ?? [],
    lastError: test.ok ? "" : test.message,
  };

  await prisma.sourceConnection.updateMany({
    where: { id: connection.id, organizationId: user.organizationId },
    data: {
      status: test.ok ? "ACTIVE" : "ERROR",
      externalId: workspaceId || workspaceName || null,
      config: config as Prisma.InputJsonObject,
    },
  });

  await recordAuditEvent(user, {
    action: "SOURCE_CONNECTED",
    subjectType: "SourceConnection",
    subjectId: connection.id,
    metadata: {
      sourceType: "SLACK",
      ok: test.ok,
      message: test.message,
      workspaceName,
      selectedChannels: config.selectedChannels,
      syncScope,
    },
  });

  return {
    ok: test.ok,
    message: test.message,
    connected: test.ok,
    workspaceName,
    workspaceId,
    selectedChannels: config.selectedChannels,
    tokenConfigured: true,
    syncScope,
    channels: test.channels ?? [],
  };
}

export async function disconnectSlackSource(user: AuthenticatedUser) {
  requireScope(user, "sources:write");
  const connection = await getConnection(user, "SLACK");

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
    where: { organizationId: user.organizationId, sourceType: "SLACK" },
  });

  await recordAuditEvent(user, {
    action: "SOURCE_CONNECTED",
    subjectType: "SourceConnection",
    subjectId: connection.id,
    metadata: { sourceType: "SLACK", disconnected: true, importedDataDeleted: true },
  });

  return { ok: true };
}
