import crypto from "node:crypto";
import type { AuthenticatedUser } from "@/types/company-brain";

export type SlackOAuthState = {
  nonce: string;
  organizationId: string;
  userId: string;
  returnTo: string;
  createdAt: number;
};

const SLACK_READ_ONLY_SCOPES = ["channels:read", "channels:history", "team:read"];

export function createSlackOAuthState(user: AuthenticatedUser, returnTo = "/sources") {
  const payload: SlackOAuthState = {
    nonce: crypto.randomBytes(16).toString("base64url"),
    organizationId: user.organizationId,
    userId: user.id,
    returnTo,
    createdAt: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = sign(encoded);

  return `${encoded}.${signature}`;
}

export function validateSlackOAuthState(state: string, expectedCookie?: string): SlackOAuthState {
  if (!state || !expectedCookie || state !== expectedCookie) {
    throw new Error("Slack OAuth state validation failed.");
  }

  const [encoded, signature] = state.split(".");

  const expectedSignature = encoded ? sign(encoded) : "";

  if (
    !encoded ||
    !signature ||
    signature.length !== expectedSignature.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
  ) {
    throw new Error("Slack OAuth state validation failed.");
  }

  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SlackOAuthState;

  if (Date.now() - payload.createdAt > 10 * 60 * 1000) {
    throw new Error("Slack OAuth state expired.");
  }

  return payload;
}

export function slackOAuthUrl(state: string) {
  const clientId = process.env.SLACK_CLIENT_ID;
  const redirectUri = process.env.SLACK_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    throw new Error("Slack OAuth is not configured.");
  }

  const url = new URL("https://slack.com/oauth/v2/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("scope", SLACK_READ_ONLY_SCOPES.join(","));
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);

  return url.toString();
}

export async function exchangeSlackOAuthCode(code: string) {
  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;
  const redirectUri = process.env.SLACK_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Slack OAuth is not configured.");
  }

  const response = await fetch("https://slack.com/api/oauth.v2.access", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code,
    }),
  });

  if (!response.ok) {
    throw new Error("Slack OAuth token exchange failed.");
  }

  const data = (await response.json()) as {
    ok: boolean;
    error?: string;
    access_token?: string;
    team?: { id?: string; name?: string };
  };

  if (!data.ok || !data.access_token) {
    throw new Error(data.error ?? "Slack OAuth token exchange failed.");
  }

  return {
    accessToken: data.access_token,
    workspaceId: data.team?.id ?? "",
    workspaceName: data.team?.name ?? "Slack",
  };
}

function sign(value: string) {
  return crypto.createHmac("sha256", oauthSecret()).update(value).digest("base64url");
}

function oauthSecret() {
  return process.env.AUTH_SESSION_SECRET || process.env.INTEGRATION_SECRET_KEY || "local-dev";
}
