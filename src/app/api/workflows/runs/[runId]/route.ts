import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { getWorkflowRun } from "@/server/operating/service";

type Params = {
  params: Promise<{ runId: string }>;
};

export async function GET(request: Request, { params }: Params) {
  const { runId } = await params;
  const run = await getWorkflowRun(getRequestSession(request), runId);

  if (!run) {
    return NextResponse.json({ error: "Workflow run not found" }, { status: 404 });
  }

  return NextResponse.json({ run });
}
