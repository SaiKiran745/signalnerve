import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportActionProposals } from "@/components/report-action-proposals";
import { getPlaceholderSession } from "@/server/auth/session";
import { getOperatingReport } from "@/server/intelligence/service";

type Props = {
  params: Promise<{
    reportId: string;
  }>;
};

export default async function ReportDetailPage({ params }: Props) {
  const { reportId } = await params;
  const report = await getOperatingReport(getPlaceholderSession(), reportId);

  if (!report) {
    notFound();
  }

  return (
    <>
      <div className="detail-toolbar">
        <Link href="/reports">Back to reports</Link>
        <ReportActionProposals />
      </div>

      <section className="page-header">
        <span className="eyebrow">Operating report</span>
        <h1>{report.title}</h1>
        <p>{report.summary}</p>
      </section>

      <section className="stack">
        {report.sections.map((section) => (
          <article className="panel" key={section.id}>
            <div className="row-between">
              <h2>{section.title}</h2>
              <span className="status-pill">{section.confidence}</span>
            </div>
            <p>{section.summary}</p>
            <div className="citation-list">
              {section.evidence.map((evidence) => (
                <Link
                  className="citation"
                  href={`/memory/${evidence.sourceArtifactId}`}
                  key={evidence.id}
                >
                  <strong>{Math.round(evidence.confidence * 100)}% evidence</strong>
                  <span>{evidence.quote}</span>
                </Link>
              ))}
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
