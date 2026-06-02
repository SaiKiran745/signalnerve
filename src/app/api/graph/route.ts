import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import {
  extractOperationalGraph,
  getDemoGraphChain,
  getGraphSnapshot,
  getGraphStats,
} from "@/server/graph/extraction-service";

export async function GET() {
  const user = getPlaceholderSession();

  return NextResponse.json({
    stats: await getGraphStats(user),
    graph: await getGraphSnapshot(user),
    chain: await getDemoGraphChain(user),
  });
}

export async function POST() {
  const user = getPlaceholderSession();
  const summary = await extractOperationalGraph(user);

  return NextResponse.json({
    summary,
    stats: await getGraphStats(user),
    graph: await getGraphSnapshot(user),
    chain: await getDemoGraphChain(user),
  });
}
