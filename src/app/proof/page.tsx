import Link from "next/link";
import type { Route } from "next";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getAuthPasswordReadiness, getPlaceholderSession } from "@/server/auth/session";
import { getAiReadiness } from "@/server/ai/status";
import { getGraphSnapshot } from "@/server/graph/extraction-service";
import { listArtifactsForUser } from "@/server/memory/store";
import { getCommandCenterSummary } from "@/server/operating/service";
import { getFeatureFlags } from "@/server/runtime/feature-flags";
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
  const crossSourceEdges = graph.edges.filter((edge) => edge.metadata.crossSource === true);
  const exampleGraphEdge = realGraphEdges[0];
  const exampleAction = commandCenter.pendingActions[0] ?? commandCenter.recentExecutedActions[0];
  const exampleAlert = commandCenter.activeAlerts[0];
  const exampleRisk = commandCenter.highestRisks[0];
  const flags = getFeatureFlags();
  const authReadiness = getAuthPasswordReadiness();
  const ai = getAiReadiness();
  const repoOverviewQuestion = qa.askVerification.find(
    (item) => item.question === "What does this repo contain?",
  );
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
  const safetyChecks = [
    {
      label: "GitHub repo connected",
      ready: Boolean(qa.connectedRepository),
      detail: qa.connectedRepository ?? "Connect one repo from Sources.",
      href: "/sources",
    },
    {
      label: "Repo overview ready",
      ready: qa.repoOverviewAnswerable,
      detail: qa.repoOverviewAnswerable
        ? "Repo structure evidence is synced."
        : "Sync README, file tree, package.json, and source summaries.",
      href: "/sources",
    },
    {
      label: "Ask has repo citations",
      ready: Boolean(repoOverviewQuestion?.realGitHubCitationCount),
      detail: repoOverviewQuestion?.realGitHubCitationCount
        ? `${repoOverviewQuestion.realGitHubCitationCount} real GitHub citations`
        : "Ask needs repo overview citations before recording.",
      href: "/ask",
    },
    {
      label: "OpenAI synthesis ready",
      ready: ai.ready,
      detail: ai.ready ? `${ai.provider} ready` : "Configure the server-side OpenAI provider.",
      href: "/api/health",
    },
    {
      label: "Demo data hidden from Ask",
      ready: flags.hideDemoDataFromAsk,
      detail: flags.hideDemoDataFromAsk
        ? "Ask is scoped away from demo data."
        : "Set HIDE_DEMO_DATA_FROM_ASK=true for recording.",
      href: "/settings",
    },
    {
      label: "Production password configured",
      ready: !authReadiness.isDefault,
      detail: authReadiness.isDefault
        ? "Replace the local development password before recording."
        : "Default development password is not in use.",
      href: "/settings",
    },
    {
      label: "Developer status hidden",
      ready: !flags.developerStatus,
      detail: flags.developerStatus
        ? "Set ENABLE_DEVELOPER_STATUS=false."
        : "Runtime diagnostics are hidden from normal UI.",
      href: "/settings",
    },
  ] satisfies Array<{ label: string; ready: boolean; detail: string; href: Route }>;
  const demoChecklist = [
    {
      label: "Landing page",
      ready: true,
      href: "/",
      instruction: "Open with the operating intelligence positioning.",
    },
    {
      label: "Login",
      ready: true,
      href: "/login",
      instruction: "Enter only the workspace password; other fields are prefilled.",
    },
    {
      label: "Sources: GitHub connected",
      ready: Boolean(qa.connectedRepository),
      href: "/sources",
      instruction: "Show the connected repo and persisted sync state.",
    },
    {
      label: "Sources: repo overview synced",
      ready: qa.repoOverviewAnswerable,
      href: "/sources",
      instruction: "Confirm repo overview, project files, and source summaries are synced.",
    },
    {
      label: "QA: repo understanding ready",
      ready: qa.repoOverviewAnswerable && qa.askCanUseRealGitHub,
      href: "/qa",
      instruction: "Use QA to prove the repo is answerable before asking questions.",
    },
    {
      label: 'Ask: "What does this repo contain?"',
      ready: Boolean(repoOverviewQuestion?.realGitHubCitationCount),
      href: "/ask",
      instruction: "Show a natural answer with real GitHub citations.",
    },
    {
      label: 'Ask: "What should engineering focus on?"',
      ready: qa.askCanUseRealGitHub,
      href: "/ask",
      instruction: "Show evidence-backed priorities or a specific missing-evidence message.",
    },
    {
      label: 'Ask: "Which issues are stale?"',
      ready: qa.sourceCoverage.issues + qa.sourceCoverage.pullRequests > 0,
      href: "/ask",
      instruction: "Use issue/PR evidence, or show the sync issues/PRs CTA.",
    },
    {
      label: "Trust",
      ready: true,
      href: "/trust",
      instruction: "Mention read-only, citations, human approval, and audit trail.",
    },
    {
      label: "Close",
      ready: true,
      href: "/",
      instruction: "Frame SignalNerve as the company brain for AI-native teams.",
    },
  ] satisfies Array<{ label: string; ready: boolean; href: Route; instruction: string }>;
  const demoReady = safetyChecks.every((item) => item.ready);
  return (
    <PageContent>
      <PageHeader
        eyebrow="First Workspace Proof"
        title="YC and design partner recording checklist"
        description="Use this internal page to confirm the GitHub wedge is ready before recording."
      />

      <div className="dashboard-grid">
        <Metric label="Connected repo" value={qa.connectedRepository ? 1 : 0} />
        <Metric label="Real GitHub artifacts" value={realGithubArtifacts.length} />
        <Metric label="GitHub chunks" value={qa.chunkCount} />
        <Metric label="Repo overview ready" value={qa.repoOverviewAnswerable ? 1 : 0} />
      </div>

      <article className="panel">
        <div className="row-between">
          <div>
            <span className="eyebrow">Recording readiness</span>
            <h2>{demoReady ? "Ready to record" : "Needs setup before recording"}</h2>
          </div>
          <span className="status-pill">{demoReady ? "Ready" : "Needs setup"}</span>
        </div>
        <dl className="metadata-list">
          <Row label="Connected repo" value={qa.connectedRepository ?? "Not connected"} />
          <Row
            label="Last synced"
            value={qa.lastSyncedAt ? new Date(qa.lastSyncedAt).toLocaleString() : "Not synced"}
          />
          <Row
            label="Repo overview readiness"
            value={qa.repoOverviewAnswerable ? "Ready" : "Needs setup"}
          />
          <Row label="Ask ready" value={qa.askCanUseRealGitHub ? "Yes" : "No"} />
          <Row
            label="Latest repo question citations"
            value={repoOverviewQuestion?.realGitHubCitationCount ?? 0}
          />
          <Row label="Real GitHub artifacts" value={realGithubArtifacts.length} />
        </dl>
      </article>

      <article className="panel">
        <div className="row-between">
          <div>
            <span className="eyebrow">Founder demo checklist</span>
            <h2>2-minute recording path</h2>
          </div>
          <span className="status-pill">
            {demoChecklist.filter((item) => item.ready).length}/{demoChecklist.length} ready
          </span>
        </div>
        <div className="verification-list">
          {demoChecklist.map((item, index) => (
            <div className="verification-row" key={item.label}>
              <div>
                <strong>
                  {index + 1}. {item.label}
                </strong>
                <span>{item.instruction}</span>
              </div>
              <div className="button-row">
                <span className="status-pill">{item.ready ? "Ready" : "Needs setup"}</span>
                <Link className="secondary-button compact-button" href={item.href}>
                  Open
                </Link>
              </div>
            </div>
          ))}
        </div>
      </article>

      <article className="panel">
        <div className="row-between">
          <div>
            <span className="eyebrow">Safety checks</span>
            <h2>Before recording</h2>
          </div>
          <span className="status-pill">
            {safetyChecks.filter((item) => item.ready).length}/{safetyChecks.length} pass
          </span>
        </div>
        <div className="checklist-grid">
          {safetyChecks.map((item) => (
            <div className="checklist-item" key={item.label}>
              <span className={item.ready ? "check-dot is-ready" : "check-dot"} />
              <span>
                {item.label}
                <small>{item.detail}</small>
              </span>
              <Link href={item.href}>{item.ready ? "Ready" : "Fix"}</Link>
            </div>
          ))}
        </div>
      </article>

      <article className="panel">
        <h2>Founder demo bullets</h2>
        <div className="mini-list">
          <span>SignalNerve is the operating intelligence layer for AI-native teams.</span>
          <span>I’m starting with GitHub because engineering teams feel this pain first.</span>
          <span>Here is a real repo connected.</span>
          <span>SignalNerve syncs repo structure, issues, PRs, and project files.</span>
          <span>QA proves whether the repo is answerable.</span>
          <span>Ask gives cited answers instead of hallucinating.</span>
          <span>If evidence is missing, it tells you what to sync.</span>
          <span>
            The long-term vision is to connect Slack, Linear, docs, meetings, and customer
            conversations into one company brain.
          </span>
        </div>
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

        <article className="panel">
          <h2>GitHub + Slack proof</h2>
          <p>
            When both sources are connected, SignalNerve can answer cross-source questions with
            GitHub and Slack evidence.
          </p>
          <div className="mini-list">
            <span>Slack workspace: {qa.slack.workspaceName ?? "Not connected"}</span>
            <span>Cross-source links: {qa.crossSource.linkCount}</span>
            <span>Example: Which Slack discussions relate to GitHub work?</span>
          </div>
          <Link className="secondary-button compact-button" href="/qa">
            Review cross-source QA
          </Link>
        </article>
      </div>

      <div className="detail-grid">
        <article className="panel">
          <h2>Trust posture</h2>
          <div className="mini-list">
            <span>Read-only first</span>
            <span>Evidence-backed answers</span>
            <span>Human approval before external actions</span>
            <span>Audit trail for sync, query, approval, and execution events</span>
          </div>
          <Link className="secondary-button compact-button" href="/trust">
            Open trust page
          </Link>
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
            <Row label="GitHub + Slack links" value={crossSourceEdges.length} />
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
