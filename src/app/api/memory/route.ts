import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { listArtifactsForUser, listChunksForArtifact } from "@/server/memory/store";

export async function GET() {
  const user = getPlaceholderSession();
  const artifacts = await Promise.all(
    (await listArtifactsForUser(user)).map(async (artifact) => ({
      ...artifact,
      chunkCount: (await listChunksForArtifact(artifact.id)).length,
    })),
  );

  return NextResponse.json({
    artifacts,
  });
}
