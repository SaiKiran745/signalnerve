import Link from "next/link";
import { getStorageRuntime } from "@/server/runtime/storage-mode";

const trustSections = [
  {
    title: "Data SignalNerve ingests",
    body: "Configured sources can ingest normalized work artifacts such as GitHub issues, pull requests, comments, labels, authors, assignees, source URLs, and demo artifacts from Slack, Linear/Jira, Notion, and meetings.",
  },
  {
    title: "Data not ingested by default",
    body: "SignalNerve does not ingest every tool in a workspace by default, does not perform broad repository discovery, and does not ingest customer data unless a source is explicitly connected or demo data is seeded.",
  },
  {
    title: "Read-only-first policy",
    body: "The current real GitHub path is read-only. No GitHub write action is performed in this phase. Permissioned actions still use demo/mock adapters and require human approval before execution.",
  },
  {
    title: "Organization scoping",
    body: "Memory, graph, reports, alerts, risks, actions, workflows, and audit logs are stored with organization IDs and queried through organization-scoped repository methods.",
  },
  {
    title: "Audit logs and traceability",
    body: "Ingestion, queries, graph extraction, report generation, alert/risk creation, feedback, action approval, execution, workflow runs, and source connect/disconnect events write audit records.",
  },
  {
    title: "Citations and evidence",
    body: "Answers, graph nodes, graph edges, reports, alerts, risks, actions, and workflow briefs carry source artifacts, evidence quotes, and confidence labels where available.",
  },
  {
    title: "Human approval before actions",
    body: "Meaningful actions are previewable and approval-gated. The product records edits, approvals, rejections, executions, and failures before anything leaves the system.",
  },
  {
    title: "Demo data vs real data labels",
    body: "Demo flows are clearly labeled. Real GitHub ingestion is gated by ALLOW_REAL_GITHUB_INGESTION=true and shown separately in the proof and QA surfaces.",
  },
  {
    title: "Deletion controls",
    body: "GitHub disconnect deletes imported GitHub artifacts for the current organization and records the event. Full retention policy controls are still a production-readiness item.",
  },
  {
    title: "No customer-data training policy",
    body: "Customer and workspace data is not used for model training unless explicitly allowed by the organization and reflected in a future contractual policy.",
  },
];

export default function TrustPage() {
  const storage = getStorageRuntime();
  const demoMode = process.env.AUTH_MODE !== "required";
  const realGitHubEnabled = process.env.ALLOW_REAL_GITHUB_INGESTION === "true";

  return (
    <section className="stack">
      <header className="page-header">
        <span className="eyebrow">Trust and Security</span>
        <h1>How SignalNerve handles evidence, access, and actions</h1>
        <p>
          This is the current trust posture for controlled design-partner use. SignalNerve is SOC
          2-ready in direction, but is not claiming SOC 2 compliance yet.
        </p>
      </header>

      <div className="detail-grid">
        <WarningCard
          title="Plaintext token storage"
          body="GitHub tokens are stored in plaintext in this local readiness build. Use a fine-grained, read-only, single-repo token only."
        />
        <WarningCard
          title={demoMode ? "Demo/dev auth mode" : "Protected auth mode"}
          body={
            demoMode
              ? "AUTH_MODE is not required, so demo fallback identity can be used locally."
              : "AUTH_MODE is required; routes expect signed-cookie or trusted-header identity."
          }
        />
        <WarningCard
          title={realGitHubEnabled ? "Real ingestion enabled" : "Real ingestion disabled"}
          body={
            realGitHubEnabled
              ? "Real GitHub ingestion is enabled for this environment."
              : "Set ALLOW_REAL_GITHUB_INGESTION=true only for a controlled real workspace."
          }
        />
        <WarningCard
          title="Database-default encryption"
          body={`Storage is currently ${storage.label}. Source data encryption beyond database/provider defaults is not implemented yet.`}
        />
      </div>

      <div className="source-grid">
        {trustSections.map((section) => (
          <article className="panel" key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </article>
        ))}
      </div>

      <article className="panel">
        <h2>Current production limitations</h2>
        <div className="mini-list">
          <span>Encrypted secret storage and GitHub OAuth are not implemented yet.</span>
          <span>Slack, Linear/Jira, Notion, and meetings remain demo-ready adapters.</span>
          <span>Enterprise SSO, retention automation, and DPA workflows are future work.</span>
          <span>Broad production rollout should wait for hosted auth and encrypted secrets.</span>
        </div>
      </article>

      <article className="panel">
        <h2>Related docs</h2>
        <div className="mini-list">
          <Link href="/settings">Settings posture</Link>
          <Link href="/activity">Audit center</Link>
          <a href="/api/health" target="_blank" rel="noreferrer">
            Health endpoint
          </a>
        </div>
      </article>
    </section>
  );
}

function WarningCard({ title, body }: { title: string; body: string }) {
  return (
    <article className="panel warning-panel">
      <span className="source-type">READINESS WARNING</span>
      <h2>{title}</h2>
      <p>{body}</p>
    </article>
  );
}
