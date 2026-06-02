import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { getIntelligenceDashboard } from "@/server/intelligence/service";

export async function GET() {
  return NextResponse.json({
    dashboard: await getIntelligenceDashboard(getPlaceholderSession()),
  });
}
