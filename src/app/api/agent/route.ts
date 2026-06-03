import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiSession } from "@/server/auth/route-guard";
import { runAgentTask } from "@/server/operating/service";

const taskSchema = z.object({
  task: z.enum([
    "prepare_weekly_company_update",
    "find_customer_risks",
    "prepare_product_planning_brief",
    "summarize_sprint_blockers",
    "turn_customer_feedback_into_roadmap_candidates",
    "investigate_project_delay",
    "prepare_customer_account_brief",
    "propose_actions_for_unresolved_alerts",
  ]),
});

export async function POST(request: Request) {
  const body = taskSchema.parse(await request.json());
  return withApiSession(request, async (user) =>
    NextResponse.json(await runAgentTask(user, body.task)),
  );
}
