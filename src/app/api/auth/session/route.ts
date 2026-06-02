import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
import { recordAuditEvent } from "@/server/audit/audit-log";

export async function GET(request: Request) {
  const session = getRequestSession(request);

  await recordAuditEvent(session, {
    action: "AUTH_PLACEHOLDER_USED",
    subjectType: "User",
    subjectId: session.id,
    metadata: {
      authProvider: session.authProvider,
      isDemoUser: session.isDemoUser,
      role: session.role,
    },
  });

  return NextResponse.json({
    user: session,
    authMode: process.env.AUTH_MODE ?? "demo",
  });
}
