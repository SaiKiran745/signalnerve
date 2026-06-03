import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { listActivity } from "@/server/operating/service";

export async function GET(request: Request) {
  const url = new URL(request.url);
  return withApiSession(request, async (user) =>
    NextResponse.json({
      ok: true,
      events: await listActivity(user, {
        action: url.searchParams.get("action") ?? undefined,
        subjectType: url.searchParams.get("subjectType") ?? undefined,
      }),
    }),
  );
}
