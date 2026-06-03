import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { proposeActionsForRisk } from "@/server/actions/service";

type Params = {
  params: Promise<{
    riskScoreId: string;
  }>;
};

export async function POST(request: Request, { params }: Params) {
  const { riskScoreId } = await params;

  return withApiSession(request, async (user) =>
    NextResponse.json({
      actions: await proposeActionsForRisk(user, riskScoreId),
    }),
  );
}
