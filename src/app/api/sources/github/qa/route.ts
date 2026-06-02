import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { getGitHubQASummary } from "@/server/sources/github-qa";

export async function GET(request: Request) {
  return NextResponse.json(await getGitHubQASummary(getRequestSession(request)));
}
