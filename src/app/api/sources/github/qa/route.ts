import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getGitHubQASummary } from "@/server/sources/github-qa";

export async function GET(request: Request) {
  return withApiSession(request, async (user) => NextResponse.json(await getGitHubQASummary(user)));
}
