import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiSession } from "@/server/auth/route-guard";
import { disconnectGitHubSource, setupGitHubSource } from "@/server/sources/github-setup";

const setupSchema = z.object({
  token: z.string().min(1),
  repository: z.string().regex(/^[^/\s]+\/[^/\s]+$/, "Use owner/repo format."),
  apiBaseUrl: z.string().url().optional(),
  includeIssues: z.boolean().optional(),
  includePullRequests: z.boolean().optional(),
  includeComments: z.boolean().optional(),
  includeReadme: z.boolean().optional(),
  includeFileTree: z.boolean().optional(),
  includeKeyFiles: z.boolean().optional(),
  includeAppSourceSummaries: z.boolean().optional(),
  includeClosed: z.boolean().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  maxItems: z.number().int().min(1).max(100).optional(),
});

export async function POST(request: Request) {
  const parsed = setupSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Use owner/repo format, for example SaiKiran745/signalnerve.",
      },
      { status: 400 },
    );
  }

  const body = parsed.data;
  return withApiSession(request, async (user) => {
    const result = await setupGitHubSource(user, body);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  });
}

export async function DELETE(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json(await disconnectGitHubSource(user)),
  );
}
