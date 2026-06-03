import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getSettingsSummary } from "@/server/operating/service";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      ok: true,
      settings: getSettingsSummary(user),
    }),
  );
}
