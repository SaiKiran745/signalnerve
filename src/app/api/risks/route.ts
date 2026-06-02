import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { listRiskScores, recalculateRiskScores } from "@/server/intelligence/service";

export async function GET() {
  return NextResponse.json({
    risks: await listRiskScores(getPlaceholderSession()),
  });
}

export async function POST() {
  return NextResponse.json({
    risks: await recalculateRiskScores(getPlaceholderSession()),
  });
}
