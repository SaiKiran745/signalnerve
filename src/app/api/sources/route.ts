import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { listRegisteredAdapters } from "@/server/integrations/registry";
import { listConnections } from "@/server/memory/store";

export async function GET(request: Request) {
  return withApiSession(request, async (user) =>
    NextResponse.json({
      ok: true,
      adapters: listRegisteredAdapters(),
      connections: await listConnections(user),
    }),
  );
}
