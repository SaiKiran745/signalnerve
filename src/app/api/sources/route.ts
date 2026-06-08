import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { listRegisteredAdapters } from "@/server/integrations/registry";
import { listConnections } from "@/server/memory/store";
import {
  attachGitHubStateToConnections,
  getGitHubSourceState,
} from "@/server/sources/github-connection-state";
import {
  attachSlackStateToConnections,
  getSlackSourceState,
} from "@/server/sources/slack-connection-state";

export async function GET(request: Request) {
  return withApiSession(request, async (user) => {
    const connections = await listConnections(user);
    const github = await getGitHubSourceState(user, connections);
    const slack = await getSlackSourceState(user, connections);

    return NextResponse.json({
      ok: true,
      adapters: listRegisteredAdapters(),
      connections: attachSlackStateToConnections(
        attachGitHubStateToConnections(connections, github),
        slack,
      ),
      github,
      slack,
    });
  });
}
