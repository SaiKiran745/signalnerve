import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getWorkflowRun } from "@/server/operating/service";

type Params = {
  params: Promise<{ runId: string }>;
};

export async function GET(request: Request, { params }: Params) {
  const { runId } = await params;
  return withApiSession(request, async (user) => {
    const run = await getWorkflowRun(user, runId);

    if (!run) {
      return NextResponse.json({ ok: false, error: "Workflow run not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, run });
  });
}
