import { NextResponse } from "next/server";
import { z } from "zod";
import { getPlaceholderSession } from "@/server/auth/session";
import {
  approveAction,
  editProposedAction,
  executeApprovedAction,
  getProposedAction,
  rejectAction,
} from "@/server/actions/service";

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
  const action = await getProposedAction(getPlaceholderSession(), actionId);

  if (!action) {
    return NextResponse.json({ error: "Action not found" }, { status: 404 });
  }

  return NextResponse.json({ action });
}

export async function PATCH(request: Request, { params }: Params) {
  const { actionId } = await params;
  const body = patchSchema.parse(await request.json());
  const user = getPlaceholderSession();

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
}
