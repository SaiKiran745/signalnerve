import Link from "next/link";
import { notFound } from "next/navigation";
import { getPlaceholderSession } from "@/server/auth/session";
import { getWorkflowRun } from "@/server/operating/service";

type Props = {
  params: Promise<{ runId: string }>;
};

export default async function WorkflowRunPage({ params }: Props) {
  const { runId } = await params;
  const run = await getWorkflowRun(getPlaceholderSession(), runId);

  if (!run) {
    notFound();
  }

  return (
    <>
      <div className="detail-toolbar">
        <Link href="/workflows">Back to workflows</Link>
      </div>
      <section className="page-header">
        <span className="eyebrow">{run.type}</span>
        <h1>{run.title}</h1>
        <p>{run.brief}</p>
      </section>
      <section className="stack">
        {run.steps.map((step) => (
          <article className="panel" key={step.id}>
            <div className="row-between">
              <h2>{step.title}</h2>
              <span className="status-pill">{step.evidence.length} evidence</span>
            </div>
            <p>{step.summary}</p>
            <div className="citation-list">
              {step.evidence.map((evidence) => (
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
        <article className="panel">
          <h2>Related actions</h2>
          <div className="graph-list">
            {run.actions.map((item) => (
              <Link className="citation" href={`/actions/${item.actionId}`} key={item.id}>
                <strong>{item.actionId}</strong>
                <span>Approval-gated action linked to this workflow run.</span>
              </Link>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}
