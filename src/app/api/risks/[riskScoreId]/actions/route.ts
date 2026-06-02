import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { proposeActionsForRisk } from "@/server/actions/service";

type Params = {
  params: Promise<{
    riskScoreId: string;
  }>;
};

export async function POST(_request: Request, { params }: Params) {
  const { riskScoreId } = await params;

  return NextResponse.json({
    actions: await proposeActionsForRisk(getPlaceholderSession(), riskScoreId),
  });
}
