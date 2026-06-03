import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { proposeActionsForAlert } from "@/server/actions/service";

type Params = {
  params: Promise<{
    alertId: string;
  }>;
};

export async function POST(request: Request, { params }: Params) {
  const { alertId } = await params;

  return withApiSession(request, async (user) =>
    NextResponse.json({
      actions: await proposeActionsForAlert(user, alertId),
    }),
  );
}
