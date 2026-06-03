import Link from "next/link";
import { getPlaceholderSession } from "@/server/auth/session";
import { getGraphSnapshot } from "@/server/graph/extraction-service";
import { listArtifactsForUser } from "@/server/memory/store";
import { getCommandCenterSummary } from "@/server/operating/service";
import { getGitHubQASummary } from "@/server/sources/github-qa";

export const dynamic = "force-dynamic";

export default async function ProofPage() {
  const user = getPlaceholderSession();
  const [artifacts, graph, commandCenter, qa] = await Promise.all([
    listArtifactsForUser(user),
    getGraphSnapshot(user),
    getCommandCenterSummary(user),
    getGitHubQASummary(user),
  ]);
  const githubArtifacts = artifacts.filter((artifact) => artifact.sourceType === "GITHUB");
  const realGithubArtifacts = githubArtifacts.filter(
    (artifact) => artifact.metadata.integrationMode === "real",
  );
  const exampleArtifact = realGithubArtifacts[0] ?? githubArtifacts[0];
  const realGraphNodes = graph.nodes.filter((node) => node.metadata.realData === true);
  const realGraphEdges = graph.edges.filter((edge) => edge.metadata.githubReference);
  const exampleGraphEdge = realGraphEdges[0];
  const exampleAction = commandCenter.pendingActions[0] ?? commandCenter.recentExecutedActions[0];
  const exampleAlert = commandCenter.activeAlerts[0];
  const exampleRisk = commandCenter.highestRisks[0];
  const readiness =
    realGithubArtifacts.length > 0
      ? "Ready to show real GitHub proof for one connected repo."
      : "Demo proof is ready. Connect one real GitHub repo to complete real workspace proof.";

  return (
    <section className="stack">
      <header className="page-header">
        <span className="eyebrow">First Workspace Proof</span>
        <h1>Can a real team connect one source and trust the output?</h1>
        <p>
          This page combines demo proof with the current real GitHub workspace state: ingestion
          quality, cited artifacts, graph connections, alerts, actions, and known limitations.
        </p>
      </header>

      <div className="dashboard-grid">
        <Metric label="Real GitHub artifacts" value={realGithubArtifacts.length} />
        <Metric label="GitHub chunks" value={qa.chunkCount} />
        <Metric label="GitHub embeddings" value={qa.embeddingCount} />
        <Metric label="Real graph nodes" value={realGraphNodes.length} />
      </div>

      <article className="panel">
        <h2>Design partner readiness</h2>
        <p>{readiness}</p>
        <dl className="metadata-list">
          <Row label="Retrieval eval" value="recall@k 1.0 on demo eval" />
          <Row label="GitHub eval" value="recall@k 1.0 on fixture eval" />
          <Row
            label="Insufficient evidence"
            value="unsupported GitHub eval question returns no citations"
          />
        </dl>
      </article>

      <div className="detail-grid">
        <article className="panel">
          <h2>Sample workspace proof</h2>
          <p>
            The guided sample workspace runs the full SignalNerve loop: capture memory, extract the
            graph, detect alerts, score risk, generate reports, propose actions, execute approved
            simulation actions, and record the audit trail.
          </p>
          <div className="mini-list">
            <Link href="/demo">Run guided demo</Link>
            <Link href="/activity">View audit trail</Link>
          </div>
        </article>

        <article className="panel">
          <h2>Real GitHub proof</h2>
          <p>
            GitHub is the first real source path. It supports scoped token setup, repo validation,
            issues, pull requests, optional comments, closed-item sync, date filters, duplicate-safe
            IDs, and QA reporting.
          </p>
          <div className="mini-list">
            <Link href="/sources">Connect GitHub</Link>
            <Link href="/qa">Inspect GitHub QA</Link>
          </div>
        </article>
      </div>

      <article className="panel">
        <h2>Example cited memory</h2>
        {exampleArtifact ? (
          <div className="citation-list">
            <Link className="citation" href={`/memory/${exampleArtifact.id}`}>
              <strong>
                {exampleArtifact.sourceType}: {exampleArtifact.title}
              </strong>
              <span>{exampleArtifact.body.slice(0, 280)}</span>
            </Link>
          </div>
        ) : (
          <p>No GitHub artifacts yet. Connect and sync a repo from Sources.</p>
        )}
      </article>

      <div className="detail-grid">
        <article className="panel">
          <h2>Graph connections</h2>
          <dl className="metadata-list">
            <Row label="Real-data nodes" value={realGraphNodes.length} />
            <Row label="GitHub linked edges" value={realGraphEdges.length} />
            <Row label="Total nodes" value={graph.nodes.length} />
            <Row label="Total edges" value={graph.edges.length} />
          </dl>
          {exampleGraphEdge ? (
            <p>
              Example connection: {exampleGraphEdge.type} with confidence{" "}
              {exampleGraphEdge.confidence.toFixed(2)}.
            </p>
          ) : (
            <p>Connect and sync a real repo with linked references to show a GitHub graph edge.</p>
          )}
        </article>

        <article className="panel">
          <h2>Detected operating loop</h2>
          <dl className="metadata-list">
            <Row label="Active alerts" value={commandCenter.activeAlerts.length} />
            <Row label="Pending approvals" value={commandCenter.pendingActions.length} />
            <Row label="Top risks" value={commandCenter.highestRisks.length} />
            <Row label="Recent actions" value={commandCenter.recentExecutedActions.length} />
          </dl>
        </article>
      </div>

      <div className="detail-grid">
        <article className="panel">
          <h2>Example alert or risk</h2>
          {exampleAlert ? (
            <p>
              {exampleAlert.title}: {exampleAlert.explanation}
            </p>
          ) : exampleRisk ? (
            <p>
              {exampleRisk.subjectName}: {exampleRisk.reason}
            </p>
          ) : (
            <p>No alert or risk generated yet. Run the demo or sync/extract a real repo.</p>
          )}
        </article>

        <article className="panel">
          <h2>Example proposed action</h2>
          {exampleAction ? (
            <p>
              {exampleAction.title}: {exampleAction.previewOutput}
            </p>
          ) : (
            <p>No proposed action yet. Generate alerts and propose actions from the dashboard.</p>
          )}
        </article>
      </div>

      <article className="panel">
        <h2>Limitations before broader production</h2>
        <div className="mini-list">
          <span>GitHub tokens are stored in plaintext in this local readiness build.</span>
          <span>Slack, Linear/Jira, Notion, and meetings remain demo adapters.</span>
          <span>
            OAuth, encrypted secret storage, and production tenant administration are next.
          </span>
          <span>
            Retrieval eval is lightweight and should be expanded with design-partner labels.
          </span>
        </div>
      </article>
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
