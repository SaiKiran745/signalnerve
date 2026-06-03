import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { listRiskScores, recalculateRiskScores } from "@/server/intelligence/service";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      risks: await listRiskScores(user),
    }),
  );
}

export async function POST(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      risks: await recalculateRiskScores(user),
    }),
  );
}
