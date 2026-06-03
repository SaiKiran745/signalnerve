import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { listArtifactsForUser, listChunksForArtifact } from "@/server/memory/store";

export async function GET(request: Request) {
  return withApiSession(request, async (user) => {
    const artifacts = await Promise.all(
      (await listArtifactsForUser(user)).map(async (artifact) => ({
        ...artifact,
        chunkCount: (await listChunksForArtifact(artifact.id)).length,
      })),
    );

    return NextResponse.json({
      artifacts,
    });
  });
}
