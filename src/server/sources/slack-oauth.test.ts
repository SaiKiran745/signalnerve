import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { createSlackOAuthState, slackOAuthUrl, validateSlackOAuthState } from "./slack-oauth";

describe("Slack OAuth helpers", () => {
  beforeEach(() => {
    process.env.AUTH_SESSION_SECRET = "test-secret";
    process.env.SLACK_CLIENT_ID = "client-123";
    process.env.SLACK_CLIENT_SECRET = "secret-123";
    process.env.SLACK_REDIRECT_URI = "https://app.signalnerve.com/api/sources/slack/oauth/callback";
  });

  it("creates and validates signed Slack OAuth state", () => {
    const state = createSlackOAuthState(getPlaceholderSession(), "/sources");
    const payload = validateSlackOAuthState(state, state);

    expect(payload.organizationId).toBe(getPlaceholderSession().organizationId);
    expect(payload.returnTo).toBe("/sources");
    expect(() => validateSlackOAuthState(state, `${state}x`)).toThrow(
      "Slack OAuth state validation failed.",
    );
  });

  it("uses read-only Slack scopes", () => {
    const url = new URL(slackOAuthUrl("state-123"));
    const scopes = url.searchParams.get("scope")?.split(",") ?? [];

    expect(scopes).toEqual(["channels:read", "channels:history", "team:read"]);
    expect(scopes.some((scope) => scope.includes("write"))).toBe(false);
  });
});
