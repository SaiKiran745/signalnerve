import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestSession } from "@/server/auth/session";
import { disconnectGitHubSource, setupGitHubSource } from "@/server/sources/github-setup";

const setupSchema = z.object({
  token: z.string().min(1),
  repository: z.string().regex(/^[^/\s]+\/[^/\s]+$/, "Use owner/repo format."),
  apiBaseUrl: z.string().url().optional(),
  includeIssues: z.boolean().optional(),
  includePullRequests: z.boolean().optional(),
  includeComments: z.boolean().optional(),
  includeClosed: z.boolean().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  maxItems: z.number().int().min(1).max(100).optional(),
});

export async function POST(request: Request) {
  const body = setupSchema.parse(await request.json());
  const result = await setupGitHubSource(getRequestSession(request), body);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}

export async function DELETE(request: Request) {
  return NextResponse.json(await disconnectGitHubSource(getRequestSession(request)));
}
