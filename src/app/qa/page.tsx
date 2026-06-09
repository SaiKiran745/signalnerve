import Link from "next/link";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getPlaceholderSession } from "@/server/auth/session";
import { getGitHubQASummary } from "@/server/sources/github-qa";

export const dynamic = "force-dynamic";

export default async function QAPage() {
  const summary = await getGitHubQASummary(getPlaceholderSession());
  const missingOverview = [
    !summary.generatedOverviewIngested && !summary.readmeIngested
      ? "README or generated overview"
      : "",
    !summary.fileTreeIngested ? "file tree" : "",
    !summary.packageJsonIngested ? "package.json" : "",
    summary.appSourceSummaryCount === 0 ? "source summaries" : "",
  ].filter(Boolean);
  const proofChecklist = [
    ["GitHub connected", Boolean(summary.connectedRepository)],
    ["Repo metadata loaded", Boolean(summary.connectedRepository)],
    ["README or generated overview", summary.readmeIngested || summary.generatedOverviewIngested],
    ["package.json ingested", summary.packageJsonIngested],
    ["File tree ingested", summary.fileTreeIngested],
    ["App/source summaries ingested", summary.appSourceSummaryCount > 0],
    [
      "Issues/PRs ingested",
      summary.sourceCoverage.issues + summary.sourceCoverage.pullRequests > 0,
    ],
    ["Chunks created", summary.chunkCount > 0],
    ["Ask ready", summary.askCanUseRealGitHub],
    ["Citations available", summary.askVerification.some((item) => item.passed)],
  ] as const;
  const readyForDemo = proofChecklist.every(([, ready]) => ready);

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
              ? "Ask can use repo overview, file tree, package, and source summary evidence."
              : "Sync file tree, package.json, and source summaries to answer repo overview questions."}
          </p>
          {!summary.readmeIngested && summary.generatedOverviewIngested ? (
            <p>
              README missing, but repo overview was generated from package.json, file tree, and
              source summaries.
            </p>
          ) : null}
        </div>
        <span className="status-pill">
          {readyForDemo ? "Design partner ready" : "Needs attention"}
        </span>
      </article>

      <article className="panel">
        <div className="row-between">
          <div>
            <span className="eyebrow">Real Repo Proof</span>
            <h2>Walkthrough readiness checklist</h2>
          </div>
          <div className="button-row">
            <Link className="secondary-button compact-button" href="/sources">
              Resync GitHub
            </Link>
            <Link className="primary-button compact-button" href="/ask">
              Ask about this repo
            </Link>
          </div>
        </div>
        <div className="checklist-grid">
          {proofChecklist.map(([label, ready]) => (
            <div className="checklist-item" key={label}>
              <span className={ready ? "check-dot is-ready" : "check-dot"} />
              <span>{label}</span>
              <strong>{ready ? "Pass" : "Missing"}</strong>
            </div>
          ))}
        </div>
      </article>

      <div className="dashboard-grid">
        <Metric label="Real GitHub artifacts" value={summary.realArtifactCount} />
        <Metric label="Real Slack artifacts" value={summary.slack.artifactCount} />
        <Metric label="GitHub + Slack links" value={summary.crossSource.linkCount} />
        <Metric label="Repo overview artifacts" value={summary.repoOverviewArtifactCount} />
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
            <Row
              label="Generated repo overview"
              value={summary.generatedOverviewIngested ? "yes" : "no"}
            />
            <Row label="File tree ingested" value={summary.fileTreeIngested ? "yes" : "no"} />
            <Row label="package.json ingested" value={summary.packageJsonIngested ? "yes" : "no"} />
            <Row label="App/source summaries" value={summary.appSourceSummaryCount} />
          </dl>
        </article>
      </div>

      <div className="detail-grid">
        <article className="panel">
          <h2>Slack readiness</h2>
          <dl className="metadata-list">
            <Row label="Connected" value={summary.slack.connected ? "yes" : "no"} />
            <Row label="Workspace" value={summary.slack.workspaceName ?? "Not connected"} />
            <Row
              label="Selected channels"
              value={
                summary.slack.selectedChannels.length
                  ? summary.slack.selectedChannels.join(", ")
                  : "None"
              }
            />
            <Row label="Messages synced" value={summary.slack.messageCount} />
            <Row label="Threads synced" value={summary.slack.threadCount} />
            <Row label="Ask ready" value={summary.slack.askReady ? "yes" : "no"} />
            <Row
              label="Latest sync"
              value={
                summary.slack.lastSyncedAt
                  ? new Date(summary.slack.lastSyncedAt).toLocaleString()
                  : "Never"
              }
            />
          </dl>
        </article>

        <article className="panel">
          <h2>Sample Slack artifacts</h2>
          <div className="mini-list">
            {summary.slack.sampleArtifacts.map((artifact) => (
              <Link href={`/memory/${artifact.id}`} key={artifact.id}>
                #{artifact.channel}: {artifact.title}
              </Link>
            ))}
            {summary.slack.sampleArtifacts.length === 0 ? <p>Slack is not connected yet.</p> : null}
          </div>
        </article>
      </div>

      <div className="detail-grid">
        <article className="panel">
          <h2>Cross-source readiness</h2>
          <dl className="metadata-list">
            <Row label="Ask ready" value={summary.crossSource.askReady ? "yes" : "no"} />
            <Row label="Links found" value={summary.crossSource.linkCount} />
            <Row label="Weak links" value={summary.crossSource.weakLinkCount} />
          </dl>
          {!summary.crossSource.askReady ? (
            <p>Connect and sync both GitHub and Slack to answer cross-source questions.</p>
          ) : null}
        </article>

        <article className="panel">
          <h2>Sample cross-source links</h2>
          <div className="mini-list">
            {summary.crossSource.sampleLinks.map((link) => (
              <span key={`${link.source}-${link.target}-${link.relationship}`}>
                {link.source} → {link.target} · {link.confidence.toFixed(2)}
              </span>
            ))}
            {summary.crossSource.sampleLinks.length === 0 ? (
              <p>Run graph extraction after syncing both sources to find relationships.</p>
            ) : null}
          </div>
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

      <article className="panel">
        <div className="row-between">
          <div>
            <span className="eyebrow">Ask verification</span>
            <h2>Repo questions with real citations</h2>
          </div>
          <Link className="secondary-button compact-button" href="/memory">
            Open memory artifacts
          </Link>
        </div>
        <div className="verification-list">
          {summary.askVerification.map((item) => (
            <div className="verification-row" key={item.question}>
              <div>
                <strong>{item.question}</strong>
                <span>
                  {item.passed
                    ? `${item.realGitHubCitationCount} real GitHub citations available`
                    : "Repo evidence is missing. Resync GitHub with README, file tree, and source summaries enabled."}
                </span>
              </div>
              <span className="status-pill">{item.passed ? "Pass" : "Fail"}</span>
            </div>
          ))}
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
