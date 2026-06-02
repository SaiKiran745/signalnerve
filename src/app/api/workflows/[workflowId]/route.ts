import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { getWorkflow } from "@/server/operating/service";

type Params = {
  params: Promise<{ workflowId: string }>;
};

export async function GET(request: Request, { params }: Params) {
  const { workflowId } = await params;
  const workflow = await getWorkflow(getRequestSession(request), workflowId);

  if (!workflow) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  }

  return NextResponse.json({ workflow });
}
