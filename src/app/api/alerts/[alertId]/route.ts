import { NextResponse } from "next/server";
import { z } from "zod";
import { getPlaceholderSession } from "@/server/auth/session";
import {
  getIntelligenceAlert,
  recordAlertFeedback,
  updateAlertStatus,
} from "@/server/intelligence/service";

const patchSchema = z.object({
  status: z.enum(["open", "acknowledged", "resolved", "dismissed"]).optional(),
  feedback: z
    .object({
      useful: z.boolean().optional(),
      correct: z.boolean().optional(),
      actionTaken: z.boolean().optional(),
      resolved: z.boolean().optional(),
      note: z.string().max(500).optional(),
    })
    .optional(),
});

type Params = {
  params: Promise<{
    alertId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { alertId } = await params;
  const alert = await getIntelligenceAlert(getPlaceholderSession(), alertId);

  if (!alert) {
    return NextResponse.json({ error: "Alert not found" }, { status: 404 });
  }

  return NextResponse.json({ alert });
}

export async function PATCH(request: Request, { params }: Params) {
  const { alertId } = await params;
  const body = patchSchema.parse(await request.json());
  const user = getPlaceholderSession();

  if (body.status) {
    await updateAlertStatus({ user, alertId, status: body.status });
  }

  if (body.feedback) {
    await recordAlertFeedback({ user, alertId, feedback: body.feedback });
  }

  return NextResponse.json({
    alert: await getIntelligenceAlert(user, alertId),
  });
}
