import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { proposeActionsForAlert } from "@/server/actions/service";

type Params = {
  params: Promise<{
    alertId: string;
  }>;
};

export async function POST(_request: Request, { params }: Params) {
  const { alertId } = await params;

  return NextResponse.json({
    actions: await proposeActionsForAlert(getPlaceholderSession(), alertId),
  });
}
