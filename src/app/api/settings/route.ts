import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { getSettingsSummary } from "@/server/operating/service";

export async function GET(request: Request) {
  return NextResponse.json({
    settings: getSettingsSummary(getRequestSession(request)),
  });
}
