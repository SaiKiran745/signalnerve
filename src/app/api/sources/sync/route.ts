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
  const parsed = syncRequestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid source sync request." }, { status: 400 });
  }
  const body = parsed.data;
  return withApiSession(request, async (user) => {
    try {
      const summaries = body.sourceType
        ? [await syncSource({ user, sourceType: body.sourceType })]
        : await syncAllSources(user);

      return NextResponse.json({
        ok: true,
        summaries,
      });
    } catch (error) {
      return NextResponse.json(
        {
          ok: false,
          error: error instanceof Error ? safeSourceError(error.message) : "Source sync failed.",
        },
        { status: 500 },
      );
    }
  });
}

function safeSourceError(message: string) {
  if (message.includes("Repository not found")) {
    return "Repository not found or token does not have access.";
  }
  if (message.includes("lacks read access") || message.includes("403")) {
    return "Your token may not include this repository or required read permissions.";
  }
  if (message.includes("Slack is not connected")) {
    return "Slack is not connected yet. Connect Slack to sync messages.";
  }
  if (message.includes("Slack token")) {
    return "Slack token is invalid or missing required read permissions.";
  }
  return "Source sync failed. Please check the connection and try again.";
}
