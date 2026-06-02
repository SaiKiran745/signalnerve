import { NextResponse } from "next/server";
import { getActionRepository } from "@/server/actions/repository";
import { getRequestSession } from "@/server/auth/session";
import { getGraphRepository } from "@/server/graph/repository";
import { getIntelligenceRepository } from "@/server/intelligence/repository";
import { syncAllSources } from "@/server/memory/ingestion-service";
import { resetMemoryStore } from "@/server/memory/store";
import { getOperatingRepository } from "@/server/operating/repository";

export async function POST(request: Request) {
  const user = getRequestSession(request);
  await resetMemoryStore(user);
  await getGraphRepository().reset(user.organizationId);
  await getIntelligenceRepository().reset(user.organizationId);
  await getActionRepository().reset(user.organizationId);
  await getOperatingRepository().reset(user.organizationId);

  const summaries = await syncAllSources(user);

  return NextResponse.json({
    seeded: true,
    summaries,
  });
}
