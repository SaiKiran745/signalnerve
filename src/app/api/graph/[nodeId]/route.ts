import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getGraphEntityDetail } from "@/server/graph/extraction-service";

type Params = {
  params: Promise<{
    nodeId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { nodeId } = await params;
  return withApiSession(_request, async (user) => {
    const detail = await getGraphEntityDetail(user, nodeId);

    if (!detail) {
      return NextResponse.json({ error: "Graph node not found" }, { status: 404 });
    }

    return NextResponse.json(detail);
  });
}
