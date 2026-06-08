import { afterEach, describe, expect, it, vi } from "vitest";
import { SlackIntegrationAdapter } from "./slack-adapter";

describe("Slack read-only adapter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("tests a Slack connection and syncs real message artifacts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);

        if (url.includes("/auth.test")) {
          return slackResponse({ ok: true, team: "SignalNerve", team_id: "T123" });
        }

        if (url.includes("/conversations.list")) {
          return slackResponse({
            ok: true,
            channels: [{ id: "C123", name: "engineering", is_channel: true }],
          });
        }

        if (url.includes("/conversations.history")) {
          return slackResponse({
            ok: true,
            messages: [
              {
                type: "message",
                text: "Blocker this week: API rollout is stuck on rate limit handling.",
                user: "U123",
                ts: "1780000000.000100",
                reply_count: 1,
              },
            ],
          });
        }

        if (url.includes("/conversations.replies")) {
          return slackResponse({
            ok: true,
            messages: [
              {
                type: "message",
                text: "Blocker this week: API rollout is stuck on rate limit handling.",
                user: "U123",
                ts: "1780000000.000100",
              },
              {
                type: "message",
                text: "Decision: keep rollout paused until retry telemetry lands.",
                user: "U456",
                ts: "1780000001.000100",
              },
            ],
          });
        }

        if (url.includes("/chat.getPermalink")) {
          return slackResponse({
            ok: true,
            permalink: "https://signalnerve.slack.com/archives/C123/p1780000000000100",
          });
        }

        return slackResponse({ ok: false, error: "missing" });
      }),
    );

    const adapter = new SlackIntegrationAdapter();
    const connection = {
      id: "connection_slack",
      organizationId: "org_1",
      sourceType: "SLACK" as const,
      displayName: "Slack",
      config: {
        token: "xoxb-test",
        syncScope: {
          channelNames: ["engineering"],
          includeThreads: true,
          windowDays: 7,
          maxMessages: 10,
        },
      },
    };

    const test = await adapter.testConnection(connection);
    const result = await adapter.sync(connection);

    expect(test.ok).toBe(true);
    expect(test.workspace?.name).toBe("SignalNerve");
    expect(result.artifacts).toHaveLength(1);
    expect(result.artifacts[0]?.sourceType).toBe("SLACK");
    expect(result.artifacts[0]?.metadata.dataMode).toBe("real");
    expect(result.artifacts[0]?.metadata.workspaceName).toBe("SignalNerve");
    expect(result.artifacts[0]?.metadata.channelName).toBe("engineering");
    expect(result.artifacts[0]?.metadata.artifactKind).toBe("slack_thread");
    expect(result.artifacts[0]?.body).toContain("Decision: keep rollout paused");
    expect(result.artifacts[0]?.url).toContain("slack.com");
  });
});

function slackResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
