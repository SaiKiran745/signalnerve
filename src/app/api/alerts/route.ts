import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { generateIntelligenceAlerts, listIntelligenceAlerts } from "@/server/intelligence/service";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      alerts: await listIntelligenceAlerts(user),
    }),
  );
}

export async function POST(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      alerts: await generateIntelligenceAlerts(user),
    }),
  );
}
