import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertDetailActions } from "@/components/alert-detail-actions";
import { getPlaceholderSession } from "@/server/auth/session";
import { getIntelligenceAlert } from "@/server/intelligence/service";

type Props = {
  params: Promise<{
    alertId: string;
  }>;
};

export default async function AlertDetailPage({ params }: Props) {
  const { alertId } = await params;
  const alert = await getIntelligenceAlert(getPlaceholderSession(), alertId);

  if (!alert) {
    notFound();
  }

  return (
    <>
      <div className="detail-toolbar">
        <Link href="/alerts">Back to alerts</Link>
      </div>

      <section className="page-header">
        <span className="eyebrow">{alert.type}</span>
        <h1>{alert.title}</h1>
        <p>{alert.explanation}</p>
      </section>

      <section className="detail-grid">
        <article className="panel">
          <h2>Status</h2>
          <dl className="metadata-list">
            <div>
              <dt>Severity</dt>
              <dd>{alert.severity}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{alert.status}</dd>
            </div>
            <div>
              <dt>Confidence</dt>
              <dd>{Math.round(alert.confidence * 100)}%</dd>
            </div>
          </dl>
        </article>
        <article className="panel">
          <h2>Suggested action</h2>
          <p>{alert.suggestedAction}</p>
        </article>
      </section>

      <section className="stack">
        <article className="panel">
          <h2>Alert controls</h2>
          <AlertDetailActions alertId={alert.id} />
        </article>

        <article className="panel">
          <h2>Evidence</h2>
          <div className="citation-list">
            {alert.evidence.map((evidence) => (
              <Link
                className="citation"
                href={`/memory/${evidence.sourceArtifactId}`}
                key={evidence.id}
              >
                <strong>{Math.round(evidence.confidence * 100)}% source evidence</strong>
                <span>{evidence.quote}</span>
              </Link>
            ))}
          </div>
        </article>

        <article className="panel">
          <h2>Feedback history</h2>
          <div className="graph-list">
            {alert.feedback.map((feedback) => (
              <div className="citation" key={feedback.id}>
                <strong>{new Date(feedback.createdAt).toLocaleString()}</strong>
                <span>
                  useful: {String(feedback.useful)} | correct: {String(feedback.correct)} | action
                  taken: {String(feedback.actionTaken)}
                </span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}
