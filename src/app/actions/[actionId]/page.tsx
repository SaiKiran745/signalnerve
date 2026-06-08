import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionDetailControls } from "@/components/action-detail-controls";
import { getPlaceholderSession } from "@/server/auth/session";
import { getProposedAction } from "@/server/actions/service";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

type Props = {
  params: Promise<{
    actionId: string;
  }>;
};

export default async function ActionDetailPage({ params }: Props) {
  const { actionId } = await params;
  const flags = getFeatureFlags();
  const action = await getProposedAction(getPlaceholderSession(), actionId);

  if (!action) {
    notFound();
  }

  return (
    <>
      <div className="detail-toolbar">
        <Link href="/actions">Back to actions</Link>
      </div>

      <section className="page-header">
        <span className="eyebrow">{action.type}</span>
        <h1>{action.title}</h1>
        <p>{action.description}</p>
      </section>

      <section className="detail-grid">
        <article className="panel">
          <h2>Status</h2>
          <dl className="metadata-list">
            <div>
              <dt>Status</dt>
              <dd>{action.status}</dd>
            </div>
            <div>
              <dt>Target</dt>
              <dd>{action.targetIntegration}</dd>
            </div>
            <div>
              <dt>Confidence</dt>
              <dd>{Math.round(action.confidence * 100)}%</dd>
            </div>
          </dl>
        </article>
        <article className="panel">
          <h2>Preview</h2>
          <p className="answer-text">{action.previewOutput}</p>
        </article>
      </section>

      <section className="stack">
        <article className="panel">
          <h2>Approval and execution</h2>
          <ActionDetailControls action={action} mockActionsEnabled={flags.mockActions} />
        </article>

        <article className="panel">
          <h2>Evidence</h2>
          <div className="citation-list">
            {action.evidence.map((evidence) => (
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

        <article className="panel">
          <h2>Execution results</h2>
          <div className="graph-list">
            {action.executions.map((execution) => (
              <div className="citation" key={execution.id}>
                <strong>
                  {execution.status} via {execution.adapter}
                </strong>
                <span>
                  {execution.errorDetails ||
                    String(execution.result.message ?? "Execution result recorded.")}
                </span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <h2>Approval history</h2>
          <div className="graph-list">
            {action.approvals.map((approval) => (
              <div className="citation" key={approval.id}>
                <strong>{approval.decision}</strong>
                <span>{approval.reason || "No reason provided."}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}
