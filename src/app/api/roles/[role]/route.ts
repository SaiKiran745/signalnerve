import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getRoleOperatingView } from "@/server/operating/service";
import type { RoleView } from "@/types/company-brain";

const roles = new Set([
  "founder",
  "product",
  "engineering",
  "customer-success",
  "support",
  "sales",
]);

type Params = {
  params: Promise<{ role: string }>;
};

export async function GET(request: Request, { params }: Params) {
  const { role } = await params;

  if (!roles.has(role)) {
    return NextResponse.json({ ok: false, error: "Role view not found" }, { status: 404 });
  }

  return withApiSession(request, async (user) =>
    NextResponse.json({
      ok: true,
      view: await getRoleOperatingView(user, role as RoleView),
    }),
  );
}
