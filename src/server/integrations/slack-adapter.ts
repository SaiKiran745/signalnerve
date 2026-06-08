import crypto from "node:crypto";
import type { IntegrationSyncResult, SourceArtifact } from "@/types/company-brain";
import type { IntegrationAdapter, IntegrationConnection, RawSourceArtifact } from "./adapter";

export type SlackSyncScope = {
  channelIds?: string[];
  channelNames?: string[];
  includeThreads?: boolean;
  windowDays?: number;
  dateFrom?: string;
  dateTo?: string;
  maxMessages?: number;
};

type SlackConfig = {
  token?: string;
  teamId?: string;
  teamName?: string;
  syncScope?: SlackSyncScope;
  apiBaseUrl?: string;
};

type SlackChannel = {
  id: string;
  name: string;
  is_channel?: boolean;
  is_archived?: boolean;
};

type SlackMessage = {
  type?: string;
  subtype?: string;
  text?: string;
  user?: string;
  username?: string;
  ts: string;
  thread_ts?: string;
  reply_count?: number;
  permalink?: string;
};

type SlackRawArtifact = {
  workspaceId: string;
  workspaceName: string;
  channelId: string;
  channelName: string;
  message: SlackMessage;
  replies?: SlackMessage[];
  permalink?: string;
  syncWindow: Record<string, unknown>;
};

export class SlackIntegrationAdapter implements IntegrationAdapter {
  sourceType = "SLACK" as const;

  async connect(connection: IntegrationConnection): Promise<IntegrationConnection> {
    return connection;
  }

  async disconnect(): Promise<void> {
    return undefined;
  }

  async testConnection(connection: IntegrationConnection): Promise<{
    ok: boolean;
    message: string;
    workspace?: { id: string; name: string };
    channels?: Array<{ id: string; name: string }>;
  }> {
    const config = this.config(connection);

    if (!config.token) {
      return { ok: false, message: "Missing Slack bot token." };
    }

    const auth = await slackApi<{ ok: boolean; team?: string; team_id?: string; error?: string }>(
      config,
      "auth.test",
    );

    if (!auth.ok) {
      return { ok: false, message: slackError(auth.error ?? "auth_failed") };
    }

    const channels = await this.listChannels(config);
    return {
      ok: true,
      message: `Connected Slack workspace ${auth.team ?? "Slack"}.`,
      workspace: { id: auth.team_id ?? "", name: auth.team ?? "Slack" },
      channels: channels.slice(0, 20).map((channel) => ({ id: channel.id, name: channel.name })),
    };
  }

  async fetchArtifacts(connection: IntegrationConnection): Promise<RawSourceArtifact[]> {
    const config = this.config(connection);

    if (!config.token) {
      throw new Error("Missing Slack bot token.");
    }

    const auth = await slackApi<{ ok: boolean; team?: string; team_id?: string; error?: string }>(
      config,
      "auth.test",
    );

    if (!auth.ok) {
      throw new Error(slackError(auth.error ?? "auth_failed"));
    }

    const scope = normalizeScope(config.syncScope);
    const channels = (await this.listChannels(config)).filter((channel) =>
      scope.channelIds.length
        ? scope.channelIds.includes(channel.id)
        : scope.channelNames.length
          ? scope.channelNames.includes(channel.name)
          : true,
    );
    const selectedChannels = channels.slice(
      0,
      scope.channelIds.length || scope.channelNames.length || 3,
    );
    const artifacts: SlackRawArtifact[] = [];

    for (const channel of selectedChannels) {
      const history = await slackApi<{
        ok: boolean;
        messages?: SlackMessage[];
        error?: string;
      }>(config, "conversations.history", {
        channel: channel.id,
        oldest: scope.oldest,
        latest: scope.latest,
        limit: String(Math.min(scope.maxMessages, 100)),
      });

      if (!history.ok) {
        throw new Error(slackError(history.error ?? "history_failed"));
      }

      for (const message of (history.messages ?? []).filter(isUsefulMessage)) {
        const permalink = await getPermalink(config, channel.id, message.ts);
        const replies =
          scope.includeThreads && message.reply_count
            ? await this.fetchReplies(config, channel.id, message.ts)
            : [];

        artifacts.push({
          workspaceId: auth.team_id ?? config.teamId ?? "",
          workspaceName: auth.team ?? config.teamName ?? "Slack",
          channelId: channel.id,
          channelName: channel.name,
          message,
          replies,
          permalink,
          syncWindow: {
            windowDays: scope.windowDays,
            dateFrom: config.syncScope?.dateFrom ?? "",
            dateTo: config.syncScope?.dateTo ?? "",
          },
        });
      }
    }

    return artifacts.slice(0, scope.maxMessages);
  }

  async normalizeArtifact(
    rawArtifact: RawSourceArtifact,
    connection: IntegrationConnection,
  ): Promise<SourceArtifact> {
    const raw = rawArtifact as SlackRawArtifact;
    const replies = raw.replies ?? [];
    const body = [raw.message, ...replies]
      .map((message) => {
        const author = message.user ?? message.username ?? "slack-user";
        return `${author}: ${cleanSlackText(message.text ?? "")}`;
      })
      .filter((line) => line.length > 8)
      .join("\n");
    const artifactKind = replies.length
      ? "slack_thread"
      : classifySlackArtifact(raw.message.text ?? "");
    const externalId = `${raw.workspaceId}:${raw.channelId}:${raw.message.thread_ts ?? raw.message.ts}`;

    return {
      id: stableSlackArtifactId(connection.organizationId, externalId),
      organizationId: connection.organizationId,
      sourceConnectionId: connection.id,
      sourceType: "SLACK",
      externalId,
      title: `#${raw.channelName}: ${shortTitle(raw.message.text ?? "Slack message")}`,
      body,
      author: raw.message.user ?? raw.message.username ?? "slack-user",
      createdAt: slackTsToIso(raw.message.ts),
      updatedAt: slackTsToIso(replies.at(-1)?.ts ?? raw.message.ts),
      url: raw.permalink ?? "",
      kind: "MESSAGE",
      metadata: {
        sourceProvider: "Slack",
        dataMode: "real",
        integrationMode: "real",
        artifactKind,
        workspaceId: raw.workspaceId,
        workspaceName: raw.workspaceName,
        channelId: raw.channelId,
        channelName: raw.channelName,
        messageTs: raw.message.ts,
        threadTs: raw.message.thread_ts ?? raw.message.ts,
        authorId: raw.message.user ?? "",
        authorDisplayName: raw.message.username ?? raw.message.user ?? "slack-user",
        permalink: raw.permalink,
        replyCount: replies.length,
        syncWindow: raw.syncWindow,
        redactionFlags: [],
      },
      permissions: {
        visibility: "organization",
        allowedRoles: ["OWNER", "ADMIN", "MEMBER"],
        allowedUserIds: [],
      },
      ingestionStatus: "ingested",
      confidence: "high",
      syncedAt: new Date().toISOString(),
    };
  }

  async sync(connection: IntegrationConnection): Promise<IntegrationSyncResult> {
    const rawArtifacts = await this.fetchArtifacts(connection);
    const artifacts = await Promise.all(
      rawArtifacts.map((artifact) => this.normalizeArtifact(artifact, connection)),
    );

    return {
      connectionId: connection.id,
      artifacts,
      nextCursor: "",
      fetchedAt: new Date().toISOString(),
    };
  }

  private async listChannels(config: SlackConfig): Promise<SlackChannel[]> {
    const result = await slackApi<{ ok: boolean; channels?: SlackChannel[]; error?: string }>(
      config,
      "conversations.list",
      { types: "public_channel", limit: "200", exclude_archived: "true" },
    );

    if (!result.ok) {
      throw new Error(slackError(result.error ?? "channel_list_failed"));
    }

    return (result.channels ?? []).filter((channel) => !channel.is_archived);
  }

  private async fetchReplies(
    config: SlackConfig,
    channelId: string,
    threadTs: string,
  ): Promise<SlackMessage[]> {
    const result = await slackApi<{ ok: boolean; messages?: SlackMessage[]; error?: string }>(
      config,
      "conversations.replies",
      { channel: channelId, ts: threadTs, limit: "50" },
    );

    if (!result.ok) {
      return [];
    }

    return (result.messages ?? []).filter(
      (message) => message.ts !== threadTs && isUsefulMessage(message),
    );
  }

  private config(connection: IntegrationConnection): SlackConfig {
    return connection.config as SlackConfig;
  }
}

async function slackApi<T>(
  config: SlackConfig,
  method: string,
  params: Record<string, string> = {},
): Promise<T> {
  const url = new URL(`${config.apiBaseUrl ?? "https://slack.com/api"}/${method}`);
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });

  if (!response.ok) {
    throw new Error(`Slack API failed with status ${response.status}.`);
  }

  return (await response.json()) as T;
}

async function getPermalink(config: SlackConfig, channelId: string, messageTs: string) {
  const result = await slackApi<{ ok: boolean; permalink?: string }>(config, "chat.getPermalink", {
    channel: channelId,
    message_ts: messageTs,
  }).catch(() => undefined);

  return result?.ok ? result.permalink : undefined;
}

function normalizeScope(scope?: SlackSyncScope) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const windowDays = Math.max(1, Math.min(Number(scope?.windowDays ?? 7), 90));
  const oldest = scope?.dateFrom
    ? Math.floor(new Date(scope.dateFrom).getTime() / 1000)
    : nowSeconds - windowDays * 86_400;
  const latest = scope?.dateTo ? Math.floor(new Date(scope.dateTo).getTime() / 1000) : nowSeconds;

  return {
    channelIds: scope?.channelIds ?? [],
    channelNames: scope?.channelNames ?? [],
    includeThreads: scope?.includeThreads ?? true,
    windowDays,
    oldest: String(oldest),
    latest: String(latest),
    maxMessages: Math.max(1, Math.min(Number(scope?.maxMessages ?? 50), 200)),
  };
}

function isUsefulMessage(message: SlackMessage) {
  return (
    message.type === "message" &&
    !message.subtype &&
    typeof message.text === "string" &&
    message.text.trim().length > 12
  );
}

function classifySlackArtifact(text: string) {
  const normalized = text.toLowerCase();

  if (/\b(decision|decided|agree|approved)\b/.test(normalized)) return "slack_decision_candidate";
  if (/\b(blocked|blocker|stuck|risk|issue)\b/.test(normalized)) return "slack_blocker_candidate";
  return "slack_message";
}

function shortTitle(text: string) {
  const cleaned = cleanSlackText(text).replace(/\s+/g, " ").trim();
  return cleaned.length > 72 ? `${cleaned.slice(0, 69).trim()}...` : cleaned || "Slack message";
}

function cleanSlackText(text: string) {
  return text
    .replace(/<@([A-Z0-9]+)>/g, "@$1")
    .replace(/<#([A-Z0-9]+)\|([^>]+)>/g, "#$2")
    .replace(/<([^|>]+)\|([^>]+)>/g, "$2")
    .replace(/<([^>]+)>/g, "$1")
    .trim();
}

function slackTsToIso(ts: string) {
  const seconds = Number(ts.split(".")[0] ?? Date.now() / 1000);
  return new Date(seconds * 1000).toISOString();
}

function stableSlackArtifactId(organizationId: string, externalId: string) {
  const digest = crypto.createHash("sha1").update(externalId).digest("hex").slice(0, 16);
  return `${organizationId}_slack_${digest}`;
}

function slackError(error: string) {
  if (error === "invalid_auth" || error === "not_authed") {
    return "Slack token is invalid or missing required read permissions.";
  }
  if (error === "channel_not_found") {
    return "Slack channel not found or token does not have access.";
  }
  if (error === "missing_scope") {
    return "Slack token is missing read-only channel/message scopes.";
  }
  return `Slack connection failed: ${error}`;
}
