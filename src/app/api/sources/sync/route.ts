import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiSession } from "@/server/auth/route-guard";
import { syncAllSources, syncSource } from "@/server/memory/ingestion-service";

const syncRequestSchema = z.object({
  sourceType: z
    .enum(["SLACK", "GITHUB", "LINEAR", "JIRA", "NOTION", "MEETING_TRANSCRIPT"])
    .optional(),
});

export async function POST(request: Request) {
  const body = syncRequestSchema.parse(await request.json().catch(() => ({})));
  return withApiSession(request, async (user) => {
    const summaries = body.sourceType
      ? [await syncSource({ user, sourceType: body.sourceType })]
      : await syncAllSources(user);

    return NextResponse.json({
      ok: true,
      summaries,
    });
  });
}
