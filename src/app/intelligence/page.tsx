import Link from "next/link";
import { getPlaceholderSession } from "@/server/auth/session";
import {
  listIntelligenceAlerts,
  listOperatingReports,
  listRiskScores,
} from "@/server/intelligence/service";
import { EmptyState, EvidenceChip, RiskBadge } from "@/components/premium-ui";

export const dynamic = "force-dynamic";

export default async function IntelligencePage() {
  const user = getPlaceholderSession();
  const [alerts, risks, reports] = await Promise.all([
    listIntelligenceAlerts(user),
    listRiskScores(user),
    listOperatingReports(user),
  ]);
  const latestReport = reports[0];

  return (
    <section className="stack">
      <header className="page-header">
        <span className="eyebrow">Intelligence</span>
        <h1>Risks, alerts, and weekly operating context</h1>
        <p>SignalNerve turns source evidence into the operating issues that need attention.</p>
      </header>

      <div className="dashboard-grid">
        <article className="panel metric-card">
          <span className="metric">{risks.length}</span>
          <h2>Risks</h2>
          <p>Customers, projects, support, delivery, and promises.</p>
        </article>
        <article className="panel metric-card">
          <span className="metric">{alerts.filter((alert) => alert.status === "open").length}</span>
          <h2>Open alerts</h2>
          <p>Evidence-backed operational gaps.</p>
        </article>
        <article className="panel metric-card">
          <span className="metric">{latestReport ? "1" : "0"}</span>
          <h2>Weekly brief</h2>
          <p>{latestReport ? latestReport.title : "Generate a brief after syncing sources."}</p>
        </article>
      </div>

      <div className="detail-grid">
        <article className="panel">
          <div className="row-between">
            <h2>Top risks</h2>
            <Link className="text-button compact-button" href="/reports">
              Weekly brief
            </Link>
          </div>
          <div className="graph-list">
            {risks.slice(0, 5).map((risk) => (
              <div className="citation insight-card" key={risk.id}>
                <RiskBadge level={risk.level} />
                <strong>{risk.subjectName}</strong>
                <span>{risk.reason}</span>
              </div>
            ))}
            {!risks.length ? (
              <EmptyState
                title="No risk scores yet"
                body="Generate intelligence after syncing a source."
              />
            ) : null}
          </div>
        </article>

        <article className="panel">
          <div className="row-between">
            <h2>Alerts</h2>
            <Link className="text-button compact-button" href="/alerts">
              View all
            </Link>
          </div>
          <div className="graph-list">
            {alerts.slice(0, 5).map((alert) => (
              <Link className="citation insight-card" href={`/alerts/${alert.id}`} key={alert.id}>
                <RiskBadge level={alert.severity} />
                <strong>{alert.title}</strong>
                <span>{alert.suggestedAction}</span>
                <EvidenceChip
                  label={alert.confidence >= 0.75 ? "Strong evidence" : "Needs review"}
                />
              </Link>
            ))}
            {!alerts.length ? (
              <EmptyState
                title="No alerts yet"
                body="Generate intelligence to detect repeated issues, missing owners, and promises at risk."
              />
            ) : null}
          </div>
        </article>
      </div>

      <article className="panel">
        <h2>Patterns to watch</h2>
        <div className="source-grid">
          <Pattern
            title="Repeated issues"
            body="Find customer pain that should become owned work."
          />
          <Pattern title="Unowned work" body="Spot decisions or promises with no follow-up." />
          <Pattern title="Promises without follow-up" body="Keep customer commitments traceable." />
        </div>
      </article>
    </section>
  );
}

function Pattern({ title, body }: { title: string; body: string }) {
  return (
    <div className="citation insight-card">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}
