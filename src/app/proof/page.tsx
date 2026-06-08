import Link from "next/link";
import { PageContent, PageHeader } from "@/components/premium-ui";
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
    (artifact) =>
      artifact.metadata.integrationMode === "real" || artifact.metadata.dataMode === "real",
  );
  const exampleArtifact = realGithubArtifacts[0] ?? githubArtifacts[0];
  const realGraphNodes = graph.nodes.filter((node) => node.metadata.realData === true);
  const realGraphEdges = graph.edges.filter((edge) => edge.metadata.githubReference);
  const exampleGraphEdge = realGraphEdges[0];
  const exampleAction = commandCenter.pendingActions[0] ?? commandCenter.recentExecutedActions[0];
  const exampleAlert = commandCenter.activeAlerts[0];
  const exampleRisk = commandCenter.highestRisks[0];
  const proofChecklist = [
    ["GitHub connected", Boolean(qa.connectedRepository)],
    ["Repo metadata loaded", Boolean(qa.connectedRepository)],
    ["README or generated overview", qa.readmeIngested || qa.generatedOverviewIngested],
    ["package.json ingested", qa.packageJsonIngested],
    ["File tree ingested", qa.fileTreeIngested],
    ["App/source summaries ingested", qa.appSourceSummaryCount > 0],
    ["Issues/PRs ingested", qa.sourceCoverage.issues + qa.sourceCoverage.pullRequests > 0],
    ["Chunks created", qa.chunkCount > 0],
    ["Ask ready", qa.askCanUseRealGitHub],
    ["Citations available", qa.askVerification.some((item) => item.passed)],
  ] as const;
  const realRepoReady = proofChecklist.every(([, ready]) => ready);
  const readiness = realRepoReady
    ? "Ready to show real GitHub proof for one connected repo."
    : "Demo proof is ready. Connect one real GitHub repo to complete real workspace proof.";

  return (
    <PageContent>
      <PageHeader
        eyebrow="First Workspace Proof"
        title="Can a real team connect one source and trust the output?"
        description="Use this page before a design partner walkthrough."
      />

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

      <article className="panel">
        <div className="row-between">
          <div>
            <span className="eyebrow">Real Repo Proof</span>
            <h2>Walkthrough gate</h2>
          </div>
          <span className="status-pill">{realRepoReady ? "Ready" : "Needs evidence"}</span>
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
        <div className="button-row">
          <Link className="secondary-button compact-button" href="/sources">
            Resync GitHub
          </Link>
          <Link className="secondary-button compact-button" href="/qa">
            Review QA
          </Link>
          <Link className="primary-button compact-button" href="/ask">
            Ask about this repo
          </Link>
          <Link className="secondary-button compact-button" href="/memory">
            Open memory artifacts
          </Link>
        </div>
      </article>

      <article className="panel">
        <div className="row-between">
          <div>
            <span className="eyebrow">Ask verification</span>
            <h2>Sample questions</h2>
          </div>
          <span className="status-pill">
            {qa.askVerification.filter((item) => item.passed).length}/{qa.askVerification.length}{" "}
            pass
          </span>
        </div>
        <div className="verification-list">
          {qa.askVerification.map((item) => (
            <div className="verification-row" key={item.question}>
              <div>
                <strong>{item.question}</strong>
                <span>
                  Status: {item.answerStatus}; citations: {item.citationCount}; real GitHub:{" "}
                  {item.realGitHubCitationCount}; demo data used: {item.demoDataUsed ? "yes" : "no"}
                </span>
              </div>
              <span className="status-pill">{item.passed ? "Pass" : "Fail"}</span>
            </div>
          ))}
        </div>
      </article>

      <div className="detail-grid">
        <article className="panel">
          <h2>Demo proof</h2>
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
        <h2>Founder walkthrough path</h2>
        <div className="walkthrough-list">
          {[
            "Landing page",
            "Login",
            "Sources: GitHub connected",
            "QA: repo understanding ready",
            'Ask: "What does this repo contain?"',
            'Ask: "What changed recently?"',
            "Intelligence",
            "Actions",
            "Trust",
            "Close with product vision",
          ].map((item, index) => (
            <div className="walkthrough-step" key={item}>
              <span>{index + 1}</span>
              <strong>{item}</strong>
            </div>
          ))}
        </div>
      </article>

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
