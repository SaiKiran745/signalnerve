import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiSession } from "@/server/auth/route-guard";
import { answerCompanyMemoryQuestion } from "@/server/memory/query-service";

const querySchema = z.object({
  question: z.string().min(3).max(500),
  sourceScope: z.enum(["all", "current_repo", "real_github", "demo"]).optional(),
});

export async function POST(request: Request) {
  const body = querySchema.parse(await request.json());
  return withApiSession(request, async (user) => {
    const result = await answerCompanyMemoryQuestion({
      user,
      question: body.question,
      sourceScope: body.sourceScope,
    });

    return NextResponse.json(result);
  });
}
