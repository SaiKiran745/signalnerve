import { NextResponse } from "next/server";
import { z } from "zod";
import { createPasswordSession, createSessionCookie } from "@/server/auth/session";
import { recordAuditEvent } from "@/server/audit/audit-log";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  organizationId: z.string().min(2).default("local-org"),
  organizationName: z.string().optional(),
  role: z.enum(["admin", "operator", "viewer"]).default("operator"),
  name: z.string().optional(),
});

export async function POST(request: Request) {
  const body = loginSchema.parse(await request.json());
  const user = createPasswordSession(body);
  await recordAuditEvent(user, {
    action: "PERMISSION_CHECKED",
    subjectType: "AuthSession",
    subjectId: user.id,
    metadata: { provider: user.authProvider, login: true, role: user.role },
  });

  return NextResponse.json(
    { user },
    {
      headers: {
        "Set-Cookie": createSessionCookie(user),
      },
    },
  );
}
