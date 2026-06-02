import { NextResponse } from "next/server";
import { getPlaceholderSession } from "@/server/auth/session";
import { getOperatingReport } from "@/server/intelligence/service";

type Params = {
  params: Promise<{
    reportId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { reportId } = await params;
  const report = await getOperatingReport(getPlaceholderSession(), reportId);

  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  return NextResponse.json({ report });
}
