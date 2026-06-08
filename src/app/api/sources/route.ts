import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { listRegisteredAdapters } from "@/server/integrations/registry";
import { listConnections } from "@/server/memory/store";
import {
  attachGitHubStateToConnections,
  getGitHubSourceState,
} from "@/server/sources/github-connection-state";

export async function GET(request: Request) {
  return withApiSession(request, async (user) => {
    const connections = await listConnections(user);
    const github = await getGitHubSourceState(user, connections);

    return NextResponse.json({
      ok: true,
      adapters: listRegisteredAdapters(),
      connections: attachGitHubStateToConnections(connections, github),
      github,
    });
  });
}
