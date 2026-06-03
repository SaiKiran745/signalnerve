import { NextResponse } from "next/server";
import { withApiSession } from "@/server/auth/route-guard";
import { getOperatingReport } from "@/server/intelligence/service";

type Params = {
  params: Promise<{
    reportId: string;
  }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { reportId } = await params;
  return withApiSession(_request, async (user) => {
    const report = await getOperatingReport(user, reportId);

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    return NextResponse.json({ report });
  });
}
