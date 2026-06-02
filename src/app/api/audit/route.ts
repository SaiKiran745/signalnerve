import { NextResponse } from "next/server";
import { listInMemoryAuditEvents } from "@/server/audit/audit-log";

export function GET() {
  return NextResponse.json({
    events: listInMemoryAuditEvents(),
  });
}
