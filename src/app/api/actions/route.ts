import { NextResponse } from "next/server";
import { listProposedActions, proposeRecommendedActions } from "@/server/actions/service";
import { withApiSession } from "@/server/auth/route-guard";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      actions: await listProposedActions(user),
    }),
  );
}

export async function POST(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      actions: await proposeRecommendedActions(user),
    }),
  );
}
