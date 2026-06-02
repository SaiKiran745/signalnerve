import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestSession } from "@/server/auth/session";
import { syncAllSources, syncSource } from "@/server/memory/ingestion-service";

const syncRequestSchema = z.object({
  sourceType: z
    .enum(["SLACK", "GITHUB", "LINEAR", "JIRA", "NOTION", "MEETING_TRANSCRIPT"])
    .optional(),
});

export async function POST(request: Request) {
  const body = syncRequestSchema.parse(await request.json().catch(() => ({})));
  const user = getRequestSession(request);
  const summaries = body.sourceType
    ? [await syncSource({ user, sourceType: body.sourceType })]
    : await syncAllSources(user);

  return NextResponse.json({
    summaries,
  });
}
