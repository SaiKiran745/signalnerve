import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { exchangeSlackOAuthCode, validateSlackOAuthState } from "@/server/sources/slack-oauth";
import { setupSlackSource } from "@/server/sources/slack-setup";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const error = url.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      new URL(`/sources?slack=${encodeURIComponent(error)}`, request.url),
    );
  }

  return withApiSession(request, async (user) => {
    try {
      const cookieStore = await cookies();
      const cookieState = cookieStore.get("slack_oauth_state")?.value;
      validateSlackOAuthState(state, cookieState);
      const token = await exchangeSlackOAuthCode(code);
      const result = await setupSlackSource(user, {
        token: token.accessToken,
        channelNames: [],
        includeThreads: true,
        windowDays: 7,
        maxMessages: 50,
      });
      const response = NextResponse.redirect(
        new URL(
          result.ok ? "/sources?slack=connected" : "/sources?slack=connection_failed",
          request.url,
        ),
      );
      response.cookies.delete("slack_oauth_state");
      return response;
    } catch {
      const response = NextResponse.redirect(new URL("/sources?slack=oauth_failed", request.url));
      response.cookies.delete("slack_oauth_state");
      return response;
    }
  });
}
