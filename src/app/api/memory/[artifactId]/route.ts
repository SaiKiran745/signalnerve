import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getArtifactForUser, listChunksForArtifact } from "@/server/memory/store";

type Params = {
  params: Promise<{
    artifactId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { artifactId } = await params;
  return withApiSession(_request, async (user) => {
    const artifact = await getArtifactForUser(user, artifactId);

    if (!artifact) {
      return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
    }

    return NextResponse.json({
      artifact,
      chunks: await listChunksForArtifact(artifact.id),
    });
  });
}
