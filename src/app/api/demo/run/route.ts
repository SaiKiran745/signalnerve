import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { runCompanyBrainDemo } from "@/server/operating/service";

export async function POST(request: Request) {
  return withApiSession(request, async (user) => {
    try {
      return NextResponse.json({
        ok: true,
        commandCenter: await runCompanyBrainDemo(user),
      });
    } catch (error) {
      console.error("Demo run failed", {
        message: error instanceof Error ? error.message : "Unknown demo failure",
      });
      return NextResponse.json(
        {
          ok: false,
          error: "Demo could not run. Please retry after refreshing the workspace.",
        },
        { status: 500 },
      );
    }
  });
}
