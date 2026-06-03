import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getIntelligenceDashboard } from "@/server/intelligence/service";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      dashboard: await getIntelligenceDashboard(user),
    }),
  );
}
