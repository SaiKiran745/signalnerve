import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiSession } from "@/server/auth/route-guard";
import { disconnectSlackSource, setupSlackSource } from "@/server/sources/slack-setup";

const setupSchema = z.object({
  token: z.string().min(1),
  channelIds: z.array(z.string()).optional(),
  channelNames: z.array(z.string()).optional(),
  includeThreads: z.boolean().optional(),
  windowDays: z.number().int().min(1).max(90).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  maxMessages: z.number().int().min(1).max(200).optional(),
  apiBaseUrl: z.string().url().optional(),
});

export async function POST(request: Request) {
  const parsed = setupSchema.safeParse(await request.json().catch(() => ({})));

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Enter a Slack bot token and valid sync settings." },
      { status: 400 },
    );
  }

  return withApiSession(request, async (user) => {
    try {
      const result = await setupSlackSource(user, parsed.data);
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    } catch (error) {
      return NextResponse.json(
        {
          ok: false,
          error:
            error instanceof Error
              ? safeSlackSetupError(error.message)
              : "Slack connection failed.",
        },
        { status: 500 },
      );
    }
  });
}

export async function DELETE(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json(await disconnectSlackSource(user)),
  );
}

function safeSlackSetupError(message: string) {
  if (message.includes("invalid") || message.includes("auth")) {
    return "Slack token is invalid or missing required read permissions.";
  }

  if (message.includes("missing_scope")) {
    return "Slack token is missing read-only channel/message scopes.";
  }

  return "Slack connection failed. Check the token and selected channels, then try again.";
}
