import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { listProposedActions, proposeRecommendedActions } from "@/server/actions/service";

export async function GET() {
  return NextResponse.json({
    actions: await listProposedActions(getPlaceholderSession()),
  });
}

export async function POST() {
  return NextResponse.json({
    actions: await proposeRecommendedActions(getPlaceholderSession()),
  });
}
