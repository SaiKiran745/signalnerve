import { NextResponse } from "next/server";
import { z } from "zod";
import {
  approveAction,
  editProposedAction,
  executeApprovedAction,
  getProposedAction,
  rejectAction,
} from "@/server/actions/service";
import { withApiSession } from "@/server/auth/route-guard";

const patchSchema = z.object({
  inputPayload: z.record(z.unknown()).optional(),
  transition: z.enum(["approve", "reject", "execute"]).optional(),
  reason: z.string().max(1000).optional(),
});

type Params = {
  params: Promise<{
    actionId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { actionId } = await params;
  return withApiSession(_request, async (user) => {
    const action = await getProposedAction(user, actionId);

    if (!action) {
      return NextResponse.json({ error: "Action not found" }, { status: 404 });
    }

    return NextResponse.json({ action });
  });
}

export async function PATCH(request: Request, { params }: Params) {
  const { actionId } = await params;
  return withApiSession(request, async (user) => {
    const body = patchSchema.parse(await request.json());

    if (body.inputPayload) {
      await editProposedAction({ user, actionId, inputPayload: body.inputPayload });
    }

    if (body.transition === "approve") {
      await approveAction({ user, actionId, reason: body.reason });
    }

    if (body.transition === "reject") {
      await rejectAction({ user, actionId, reason: body.reason });
    }

    if (body.transition === "execute") {
      await executeApprovedAction(user, actionId);
    }

    return NextResponse.json({
      action: await getProposedAction(user, actionId),
    });
  });
}
