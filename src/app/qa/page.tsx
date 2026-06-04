import Link from "next/link";
import { getPlaceholderSession } from "@/server/auth/session";
import { getGitHubQASummary } from "@/server/sources/github-qa";

export const dynamic = "force-dynamic";

export default async function QAPage() {
  const summary = await getGitHubQASummary(getPlaceholderSession());

  return (
    <section className="stack">
      <header className="page-header">
        <span className="eyebrow">Real Workspace QA</span>
        <h1>GitHub ingestion quality</h1>
        <p>
          Validate that one real repository produced useful memory, chunks, embeddings, metadata,
          and citations before showing it to a design partner.
        </p>
      </header>

      <div className="dashboard-grid">
        <Metric label="Real GitHub artifacts" value={summary.realArtifactCount} />
        <Metric label="Repo overview artifacts" value={summary.repoOverviewArtifactCount} />
        <Metric label="Demo GitHub artifacts" value={summary.demoArtifactCount} />
        <Metric label="Chunks" value={summary.chunkCount} />
        <Metric label="Embeddings" value={summary.embeddingCount} />
      </div>

      <article className="panel">
        <h2>Ask readiness</h2>
        <dl className="metadata-list">
          <Row label="Connected repo" value={summary.connectedRepository ?? "Not connected"} />
          <Row
            label="Last real GitHub sync"
            value={summary.lastSyncedAt ? new Date(summary.lastSyncedAt).toLocaleString() : "Never"}
          />
          <Row label="Ask can use real GitHub" value={summary.askCanUseRealGitHub ? "yes" : "no"} />
          <Row
            label="Repo overview answerable"
            value={summary.repoOverviewAnswerable ? "yes" : "no"}
          />
          <Row label="Duplicate artifacts" value={summary.duplicateCount} />
        </dl>
      </article>

      <div className="detail-grid">
        <article className="panel">
          <h2>Graph extraction</h2>
          <dl className="metadata-list">
            <Row label="Has run" value={summary.graphExtraction.hasRun ? "yes" : "no"} />
            <Row label="Real-data nodes" value={summary.graphExtraction.realNodeCount} />
            <Row label="GitHub linked edges" value={summary.graphExtraction.realEdgeCount} />
          </dl>
        </article>

        <article className="panel">
          <h2>Real-data intelligence</h2>
          <dl className="metadata-list">
            <Row label="Alerts" value={summary.realDataIntelligence.alertCount} />
            <Row label="Risks" value={summary.realDataIntelligence.riskCount} />
            <Row label="Actions" value={summary.realDataIntelligence.actionCount} />
          </dl>
        </article>
      </div>

      <div className="detail-grid">
        <article className="panel">
          <h2>Coverage</h2>
          <dl className="metadata-list">
            <Row label="Issues" value={summary.sourceCoverage.issues} />
            <Row label="Pull requests" value={summary.sourceCoverage.pullRequests} />
            <Row label="With comments" value={summary.sourceCoverage.commentsIncluded} />
            <Row label="README ingested" value={summary.readmeIngested ? "yes" : "no"} />
            <Row label="File tree ingested" value={summary.fileTreeIngested ? "yes" : "no"} />
            <Row label="package.json ingested" value={summary.packageJsonIngested ? "yes" : "no"} />
            <Row label="App/source summaries" value={summary.appSourceSummaryCount} />
            <Row
              label="Last sync"
              value={
                summary.lastSyncedAt ? new Date(summary.lastSyncedAt).toLocaleString() : "Never"
              }
            />
          </dl>
        </article>

        <article className="panel">
          <h2>Missing fields</h2>
          <dl className="metadata-list">
            {Object.entries(summary.missingFields).map(([field, count]) => (
              <Row label={field} value={count} key={field} />
            ))}
          </dl>
        </article>
      </div>

      <div className="detail-grid">
        <ListPanel
          title="Top labels"
          items={summary.topLabels.map((item) => `${item.label}: ${item.count}`)}
        />
        <ListPanel
          title="Top authors"
          items={summary.topAuthors.map((item) => `${item.label}: ${item.count}`)}
        />
      </div>

      <article className="panel">
        <h2>Sample real GitHub artifacts</h2>
        <div className="mini-list">
          {summary.sampleRealArtifacts.map((artifact) => (
            <Link href={`/memory/${artifact.id}`} key={artifact.id}>
              {artifact.kind}: {artifact.title}
            </Link>
          ))}
          {summary.sampleRealArtifacts.length === 0 ? (
            <p>No real GitHub artifacts ingested yet.</p>
          ) : null}
        </div>
      </article>

      {summary.syncErrors.length > 0 ? (
        <article className="panel">
          <h2>Sync errors</h2>
          <div className="mini-list">
            {summary.syncErrors.map((error) => (
              <span key={error}>{error}</span>
            ))}
          </div>
        </article>
      ) : null}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <article className="panel">
      <span className="metric">{value}</span>
      <p>{label}</p>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function ListPanel({ title, items }: { title: string; items: string[] }) {
  return (
    <article className="panel">
      <h2>{title}</h2>
      <div className="mini-list">
        {items.length > 0 ? items.map((item) => <span key={item}>{item}</span>) : <p>None yet.</p>}
      </div>
    </article>
  );
}
