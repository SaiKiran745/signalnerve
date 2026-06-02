import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { runCompanyBrainDemo } from "@/server/operating/service";

export async function POST(request: Request) {
  return NextResponse.json({
    commandCenter: await runCompanyBrainDemo(getRequestSession(request)),
  });
}
