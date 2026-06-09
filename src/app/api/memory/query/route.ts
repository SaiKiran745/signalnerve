import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiSession } from "@/server/auth/route-guard";
import { answerCompanyMemoryQuestion } from "@/server/memory/query-service";

const querySchema = z.object({
  question: z.string().min(3).max(500),
  sourceScope: z
    .enum(["all", "all_real", "github_slack", "current_repo", "real_github", "real_slack", "demo"])
    .optional(),
});

export async function POST(request: Request) {
  const parsed = querySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Ask a question with at least 3 characters." },
      { status: 400 },
    );
  }
  const body = parsed.data;
  return withApiSession(request, async (user) => {
    try {
      const result = await answerCompanyMemoryQuestion({
        user,
        question: body.question,
        sourceScope: body.sourceScope,
      });

      return NextResponse.json(result);
    } catch {
      return NextResponse.json(
        { ok: false, error: "SignalNerve could not answer right now. Please try again." },
        { status: 500 },
      );
    }
  });
}
