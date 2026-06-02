import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestSession } from "@/server/auth/session";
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
  return NextResponse.json(await runAgentTask(getRequestSession(request), body.task));
}
