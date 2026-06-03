import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { listWorkflowRuns, listWorkflows, runWorkflow } from "@/server/operating/service";
import { z } from "zod";

const runSchema = z.object({
  workflowType: z.enum([
    "WEEKLY_LEADERSHIP_REVIEW",
    "PRODUCT_PLANNING",
    "SPRINT_PLANNING",
    "CUSTOMER_RISK_REVIEW",
    "SUPPORT_ESCALATION_REVIEW",
    "ROADMAP_EVIDENCE_REVIEW",
    "POSTMORTEM_GENERATION",
    "INVESTOR_UPDATE_PREP",
  ]),
});

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      ok: true,
      workflows: await listWorkflows(user),
      runs: await listWorkflowRuns(user),
    }),
  );
}

export async function POST(request: Request) {
  const body = runSchema.parse(await request.json());
  return withApiSession(request, async (user) =>
    NextResponse.json({
      ok: true,
      run: await runWorkflow(user, body.workflowType),
    }),
  );
}
