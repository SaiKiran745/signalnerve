import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestSession } from "@/server/auth/session";
import { answerCompanyMemoryQuestion } from "@/server/memory/query-service";

const querySchema = z.object({
  question: z.string().min(3).max(500),
});

export async function POST(request: Request) {
  const body = querySchema.parse(await request.json());
  const result = await answerCompanyMemoryQuestion({
    user: getRequestSession(request),
    question: body.question,
  });

  return NextResponse.json(result);
}
