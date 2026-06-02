import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { getGraphEntityDetail } from "@/server/graph/extraction-service";

type Params = {
  params: Promise<{
    nodeId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { nodeId } = await params;
  const detail = await getGraphEntityDetail(getPlaceholderSession(), nodeId);

  if (!detail) {
    return NextResponse.json({ error: "Graph node not found" }, { status: 404 });
  }

  return NextResponse.json(detail);
}
