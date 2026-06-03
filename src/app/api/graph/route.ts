import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import {
  extractOperationalGraph,
  getDemoGraphChain,
  getGraphSnapshot,
  getGraphStats,
} from "@/server/graph/extraction-service";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      stats: await getGraphStats(user),
      graph: await getGraphSnapshot(user),
      chain: await getDemoGraphChain(user),
    }),
  );
}

export async function POST(request: Request) {
  return withApiSession(request, async (user) => {
    const summary = await extractOperationalGraph(user);

    return NextResponse.json({
      summary,
      stats: await getGraphStats(user),
      graph: await getGraphSnapshot(user),
      chain: await getDemoGraphChain(user),
    });
  });
}
