import Link from "next/link";
import { notFound } from "next/navigation";
import { getPlaceholderSession } from "@/server/auth/session";
import { getArtifactForUser, listChunksForArtifact } from "@/server/memory/store";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{
    artifactId: string;
  }>;
};

export default async function ArtifactDetailPage({ params }: PageProps) {
  const { artifactId } = await params;
  const artifact = await getArtifactForUser(getPlaceholderSession(), artifactId);

  if (!artifact) {
    notFound();
  }

  const chunks = await listChunksForArtifact(artifact.id);

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">{artifact.sourceType}</span>
        <h1>{artifact.title}</h1>
        <p>{artifact.body}</p>
      </section>

      <div className="detail-toolbar">
        <Link href="/memory">Back to memory</Link>
        <a href={artifact.url} target="_blank" rel="noreferrer">
          Open source
        </a>
      </div>

      <section className="detail-grid">
        <article className="panel">
          <h2>Source metadata</h2>
          <dl className="metadata-list">
            <div>
              <dt>Author</dt>
              <dd>{artifact.author}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{new Date(artifact.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>{new Date(artifact.updatedAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt>Confidence</dt>
              <dd>{artifact.confidence}</dd>
            </div>
          </dl>
        </article>

        <article className="panel">
          <h2>Citation info</h2>
          <p>
            This artifact can be cited by query answers through its source URL and chunk-level
            excerpts. Permission visibility is {artifact.permissions.visibility}.
          </p>
        </article>
      </section>

      <section className="chunk-stack" aria-label="Artifact chunks">
        <h2>Chunks</h2>
        {chunks.map((chunk) => (
          <article className="panel" key={chunk.id}>
            <div className="row-between">
              <strong>Chunk {chunk.sequence + 1}</strong>
              <span className="muted">{chunk.tokenCount} tokens</span>
            </div>
            <p>{chunk.content}</p>
          </article>
        ))}
      </section>
    </>
  );
}
