import Link from "next/link";
import { notFound } from "next/navigation";
import { getPlaceholderSession } from "@/server/auth/session";
import { getGraphEntityDetail } from "@/server/graph/extraction-service";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{
    nodeId: string;
  }>;
};

export default async function GraphEntityPage({ params }: PageProps) {
  const { nodeId } = await params;
  const detail = await getGraphEntityDetail(getPlaceholderSession(), nodeId);

  if (!detail) {
    notFound();
  }

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">{detail.node.type}</span>
        <h1>{detail.node.name}</h1>
        <p>{detail.node.evidenceQuote}</p>
      </section>

      <div className="detail-toolbar">
        <Link href="/graph">Back to graph</Link>
        <Link href={`/memory/${detail.node.sourceArtifactId}`}>Open source artifact</Link>
      </div>

      <section className="detail-grid">
        <article className="panel">
          <h2>Entity evidence</h2>
          <p>{detail.node.evidenceQuote}</p>
          <p className="muted">
            Confidence {Math.round(detail.node.confidence * 100)}% · {detail.node.correctionStatus}
          </p>
        </article>

        <article className="panel">
          <h2>Connected nodes</h2>
          <div className="mini-list">
            {detail.connectedNodes.map((node) => (
              <Link href={`/graph/${node.id}`} key={node.id}>
                {node.type}: {node.name}
              </Link>
            ))}
          </div>
        </article>
      </section>

      <section className="chunk-stack">
        <h2>Relationships</h2>
        {detail.connectedEdges.map((edge) => (
          <article className="panel" key={edge.id}>
            <div className="row-between">
              <strong>{edge.type}</strong>
              <span className="status-pill">{Math.round(edge.confidence * 100)}%</span>
            </div>
            <p>{edge.evidenceQuote}</p>
            <Link href={`/memory/${edge.sourceArtifactId}`}>View source evidence</Link>
          </article>
        ))}
      </section>
    </>
  );
}
