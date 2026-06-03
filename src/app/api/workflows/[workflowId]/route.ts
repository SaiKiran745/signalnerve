import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getWorkflow } from "@/server/operating/service";

type Params = {
  params: Promise<{ workflowId: string }>;
};

export async function GET(request: Request, { params }: Params) {
  const { workflowId } = await params;
  return withApiSession(request, async (user) => {
    const workflow = await getWorkflow(user, workflowId);

    if (!workflow) {
      return NextResponse.json({ ok: false, error: "Workflow not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, workflow });
  });
}
