import Link from "next/link";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";
import { getStorageRuntime } from "@/server/runtime/storage-mode";

const trustCards = [
  {
    title: "Read-only first",
    body: "SignalNerve starts by reading connected work sources. It does not write to GitHub or Slack in the current real-source flow.",
  },
  {
    title: "Source access is controlled by you",
    body: "Customers choose which sources, repositories, and Slack channels to connect, and can disconnect imported data from the workspace.",
  },
  {
    title: "Encrypted integration tokens",
    body: "GitHub and Slack tokens are encrypted server-side when INTEGRATION_SECRET_KEY is configured and are never returned to the browser.",
  },
  {
    title: "Slack OAuth or controlled token setup",
    body: "Slack OAuth is the recommended path. Manual bot token setup remains available for controlled workspaces, using read-only scopes only.",
  },
  {
    title: "Evidence-backed answers",
    body: "Answers, alerts, reports, actions, and graph relationships point back to source artifacts and evidence quotes.",
  },
  {
    title: "Human approval",
    body: "Meaningful actions are previewed and approval-gated before execution.",
  },
  {
    title: "Audit trail",
    body: "Source syncs, queries, graph extraction, alerts, approvals, executions, and workflow runs are logged.",
  },
  {
    title: "Data deletion",
    body: "Connected GitHub and Slack data can be disconnected and removed for the current workspace.",
  },
  {
    title: "Current limitations",
    body: "Built toward SOC 2-ready controls. Not SOC 2 certified yet.",
  },
];

export default function TrustPage() {
  const flags = getFeatureFlags();
  const storage = getStorageRuntime();

  return (
    <PageContent>
      <PageHeader
        eyebrow="Trust"
        title="Understand how SignalNerve protects data."
        description="Read-only first, evidence-backed answers, human approval, and auditability."
      />

      <div className="source-grid">
        {trustCards.map((section) => (
          <article className="panel" key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </article>
        ))}
      </div>

      <article className="panel">
        <h2>Security details</h2>
        <details className="disclosure">
          <summary>What SignalNerve ingests</summary>
          <p>
            Configured sources can ingest normalized work artifacts such as GitHub issues, pull
            requests, comments, labels, authors, assignees, URLs, Slack channel messages, and Slack
            thread replies when connected.
          </p>
        </details>
        <details className="disclosure">
          <summary>What is not ingested by default</summary>
          <p>
            SignalNerve does not crawl every workspace tool by default, does not perform broad
            repository discovery, and does not ingest customer data unless a source is connected.
          </p>
        </details>
        <details className="disclosure">
          <summary>Token and encryption limitations</summary>
          <p>
            Use scoped, read-only tokens for real source setup. Slack OAuth requests channel and
            team read scopes only; manual Slack tokens should use the same read-only posture.
            Integration tokens are encrypted server-side when INTEGRATION_SECRET_KEY is configured.
            Automated retention controls are still production-hardening work.
          </p>
        </details>
        {flags.developerStatus ? (
          <details className="disclosure">
            <summary>Developer diagnostics</summary>
            <p>{storage.label}</p>
          </details>
        ) : null}
      </article>

      <article className="panel">
        <h2>Related</h2>
        <div className="mini-list">
          <Link href="/settings">Workspace settings</Link>
          <Link href="/activity">Audit trail</Link>
        </div>
      </article>
    </PageContent>
  );
}
