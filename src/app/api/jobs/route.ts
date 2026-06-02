import { NextResponse } from "next/server";
import { jobQueue } from "@/server/jobs/queue";

export async function GET() {
  return NextResponse.json({
    jobs: await jobQueue.list(),
  });
}
