import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { generateWeeklyOperatingReport, listOperatingReports } from "@/server/intelligence/service";

export async function GET() {
  return NextResponse.json({
    reports: await listOperatingReports(getPlaceholderSession()),
  });
}

export async function POST() {
  return NextResponse.json({
    report: await generateWeeklyOperatingReport(getPlaceholderSession()),
  });
}
