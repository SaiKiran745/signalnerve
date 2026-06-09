import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { createSlackOAuthState, slackOAuthUrl } from "@/server/sources/slack-oauth";

export async function GET(request: Request) {
  return withApiSession(request, async (user) => {
    try {
      const state = createSlackOAuthState(user);
      const response = NextResponse.redirect(slackOAuthUrl(state));
      response.cookies.set("slack_oauth_state", state, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 10 * 60,
      });
      return response;
    } catch {
      return NextResponse.redirect(new URL("/sources?slack=oauth_not_configured", request.url));
    }
  });
}
