import Link from "next/link";
import { notFound } from "next/navigation";
import { getPlaceholderSession } from "@/server/auth/session";
import { getWorkflow } from "@/server/operating/service";

type Props = {
  params: Promise<{ workflowId: string }>;
};

export default async function WorkflowDetailPage({ params }: Props) {
  const { workflowId } = await params;
  const workflow = await getWorkflow(getPlaceholderSession(), workflowId);

  if (!workflow) {
    notFound();
  }

  return (
    <>
      <div className="detail-toolbar">
        <Link href="/workflows">Back to workflows</Link>
      </div>
      <section className="page-header">
        <span className="eyebrow">{workflow.type}</span>
        <h1>{workflow.title}</h1>
        <p>{workflow.description}</p>
      </section>
      <section className="detail-grid">
        <article className="panel">
          <h2>Cadence</h2>
          <p>{workflow.cadence}</p>
        </article>
        <article className="panel">
          <h2>Trust model</h2>
          <p>Every run gathers evidence and links proposed actions without executing them.</p>
        </article>
      </section>
    </>
  );
}
