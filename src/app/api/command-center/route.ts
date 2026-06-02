import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { getCommandCenterSummary } from "@/server/operating/service";

export async function GET(request: Request) {
  return NextResponse.json({
    commandCenter: await getCommandCenterSummary(getRequestSession(request)),
  });
}
