import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { listRegisteredAdapters } from "@/server/integrations/registry";
import { listConnections } from "@/server/memory/store";

export async function GET(request: Request) {
  return NextResponse.json({
    adapters: listRegisteredAdapters(),
    connections: await listConnections(getRequestSession(request)),
  });
}
