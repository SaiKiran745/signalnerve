import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { generateIntelligenceAlerts, listIntelligenceAlerts } from "@/server/intelligence/service";

export async function GET() {
  return NextResponse.json({
    alerts: await listIntelligenceAlerts(getPlaceholderSession()),
  });
}

export async function POST() {
  return NextResponse.json({
    alerts: await generateIntelligenceAlerts(getPlaceholderSession()),
  });
}
