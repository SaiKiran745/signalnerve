import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { getArtifactForUser, listChunksForArtifact } from "@/server/memory/store";

type Params = {
  params: Promise<{
    artifactId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const user = getPlaceholderSession();
  const { artifactId } = await params;
  const artifact = await getArtifactForUser(user, artifactId);

  if (!artifact) {
    return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
  }

  return NextResponse.json({
    artifact,
    chunks: await listChunksForArtifact(artifact.id),
  });
}
