import Link from "next/link";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getPlaceholderSession } from "@/server/auth/session";
import { getGitHubQASummary } from "@/server/sources/github-qa";

export const dynamic = "force-dynamic";

export default async function QAPage() {
  const summary = await getGitHubQASummary(getPlaceholderSession());
  const missingOverview = [
    !summary.readmeIngested ? "README" : "",
    !summary.fileTreeIngested ? "file tree" : "",
    !summary.packageJsonIngested ? "package.json" : "",
    summary.appSourceSummaryCount === 0 ? "source summaries" : "",
  ].filter(Boolean);

  return (
    <PageContent>
      <PageHeader
        eyebrow="Real Workspace QA"
        title="GitHub ingestion quality"
        description="Validate real repository memory, citations, and repo overview readiness."
      />

      <article className="panel qa-hero">
        <div>
          <span className="eyebrow">Repo overview</span>
          <h2>
            {summary.repoOverviewAnswerable
              ? "Ready to answer repo questions"
              : "Needs repo content sync"}
          </h2>
          <p>
            {summary.repoOverviewAnswerable
              ? "Ask can use README, file tree, package, and source summary evidence."
              : "Sync README, file tree, and source summaries to answer repo overview questions."}
          </p>
        </div>
        <span className="status-pill">
          {summary.repoOverviewAnswerable ? "Repo overview ready" : "Missing requirements"}
        </span>
      </article>

      <div className="dashboard-grid">
        <Metric label="Real GitHub artifacts" value={summary.realArtifactCount} />
        <Metric label="Repo overview artifacts" value={summary.repoOverviewArtifactCount} />
        <Metric label="Demo GitHub artifacts" value={summary.demoArtifactCount} />
      </div>

      <div className="detail-grid">
        <article className="panel">
          <h2>Real GitHub readiness</h2>
          <dl className="metadata-list">
            <Row label="Connected repo" value={summary.connectedRepository ?? "Not connected"} />
            <Row
              label="Last sync"
              value={
                summary.lastSyncedAt ? new Date(summary.lastSyncedAt).toLocaleString() : "Never"
              }
            />
            <Row
              label="Ask can use real GitHub"
              value={summary.askCanUseRealGitHub ? "yes" : "no"}
            />
            <Row label="Chunks" value={summary.chunkCount} />
            <Row label="Embeddings" value={summary.embeddingCount} />
          </dl>
        </article>

        <article className="panel">
          <h2>Missing requirements</h2>
          {missingOverview.length ? (
            <div className="mini-list">
              {missingOverview.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          ) : (
            <p>README, file tree, package, and source summaries are present.</p>
          )}
        </article>
      </div>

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
          <h2>Coverage</h2>
          <dl className="metadata-list">
            <Row label="Issues" value={summary.sourceCoverage.issues} />
            <Row label="Pull requests" value={summary.sourceCoverage.pullRequests} />
            <Row label="With comments" value={summary.sourceCoverage.commentsIncluded} />
            <Row label="README ingested" value={summary.readmeIngested ? "yes" : "no"} />
            <Row label="File tree ingested" value={summary.fileTreeIngested ? "yes" : "no"} />
            <Row label="package.json ingested" value={summary.packageJsonIngested ? "yes" : "no"} />
            <Row label="App/source summaries" value={summary.appSourceSummaryCount} />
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
    </PageContent>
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
