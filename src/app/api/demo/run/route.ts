import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { runCompanyBrainDemo } from "@/server/operating/service";

export async function POST(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      ok: true,
      commandCenter: await runCompanyBrainDemo(user),
    }),
  );
}
