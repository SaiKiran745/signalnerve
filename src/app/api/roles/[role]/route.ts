import { NextResponse } from "next/server";
import { getRequestSession } from "@/server/auth/session";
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
    return NextResponse.json({ error: "Role view not found" }, { status: 404 });
  }

  return NextResponse.json({
    view: await getRoleOperatingView(getRequestSession(request), role as RoleView),
  });
}
