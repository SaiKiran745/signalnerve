import { NextResponse } from "next/server";
import { getActionRepository } from "@/server/actions/repository";
import { withApiSession } from "@/server/auth/route-guard";
import { getGraphRepository } from "@/server/graph/repository";
import { getIntelligenceRepository } from "@/server/intelligence/repository";
import { syncAllSources } from "@/server/memory/ingestion-service";
import { resetMemoryStore } from "@/server/memory/store";
import { getOperatingRepository } from "@/server/operating/repository";

export async function POST(request: Request) {
  return withApiSession(request, async (user) => {
    await resetMemoryStore(user);
    await getGraphRepository().reset(user.organizationId);
    await getIntelligenceRepository().reset(user.organizationId);
    await getActionRepository().reset(user.organizationId);
    await getOperatingRepository().reset(user.organizationId);

    const summaries = await syncAllSources(user);

    return NextResponse.json({
      ok: true,
      seeded: true,
      summaries,
    });
  });
}
