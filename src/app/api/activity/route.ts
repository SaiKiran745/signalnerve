import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { listActivity } from "@/server/operating/service";

export async function GET(request: Request) {
  const url = new URL(request.url);
  return NextResponse.json({
    events: await listActivity(getRequestSession(request), {
      action: url.searchParams.get("action") ?? undefined,
      subjectType: url.searchParams.get("subjectType") ?? undefined,
    }),
  });
}
