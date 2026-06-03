import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { generateWeeklyOperatingReport, listOperatingReports } from "@/server/intelligence/service";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      reports: await listOperatingReports(user),
    }),
  );
}

export async function POST(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      report: await generateWeeklyOperatingReport(user),
    }),
  );
}
