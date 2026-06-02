"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { IntelligenceDashboard, ProposedAction } from "@/types/company-brain";

export function DashboardIntelligence() {
  const [dashboard, setDashboard] = useState<IntelligenceDashboard | null>(null);
  const [pendingActions, setPendingActions] = useState<ProposedAction[]>([]);
  const [isRunning, setIsRunning] = useState(false);

  async function loadDashboard() {
    const [dashboardResponse, actionsResponse] = await Promise.all([
      fetch("/api/intelligence/dashboard", { cache: "no-store" }),
      fetch("/api/actions", { cache: "no-store" }),
    ]);
    const dashboardData = (await dashboardResponse.json()) as { dashboard: IntelligenceDashboard };
    const actionsData = (await actionsResponse.json()) as { actions: ProposedAction[] };
    setDashboard(dashboardData.dashboard);
    setPendingActions(
      actionsData.actions.filter((action) => action.status === "pending_approval").slice(0, 5),
    );
  }

  async function generateIntelligence() {
    setIsRunning(true);
    await fetch("/api/demo/seed", { method: "POST" });
    await fetch("/api/graph", { method: "POST" });
    await fetch("/api/alerts", { method: "POST" });
    await fetch("/api/risks", { method: "POST" });
    await fetch("/api/reports", { method: "POST" });
    await fetch("/api/actions", { method: "POST" });
    await loadDashboard();
    setIsRunning(false);
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  return (
    <section className="stack">
      <div className="action-bar">
        <button
          className="primary-button"
          onClick={() => void generateIntelligence()}
          disabled={isRunning}
        >
          Generate operating intelligence
        </button>
        <span className="muted">
          {isRunning
            ? "Generating..."
            : "Seed, extract, alert, score, and report in one demo flow."}
        </span>
      </div>

      <div className="dashboard-grid">
        <article className="panel">
          <span className="metric">{dashboard?.activeAlerts.length ?? 0}</span>
          <h2>Active alerts</h2>
          <p>Open or acknowledged operational gaps requiring attention.</p>
        </article>
        <article className="panel">
          <span className="metric">{dashboard?.highestRisks[0]?.level ?? "none"}</span>
          <h2>Highest risk</h2>
          <p>{dashboard?.highestRisks[0]?.subjectName ?? "No risk scores calculated yet."}</p>
        </article>
        <article className="panel">
          <span className="metric">{pendingActions.length}</span>
          <h2>Pending approvals</h2>
          <p>Evidence-backed proposed actions waiting for human approval.</p>
        </article>
      </div>

      <div className="detail-grid">
        <article className="panel">
          <h2>Needs attention</h2>
          <div className="graph-list">
            {(dashboard?.activeAlerts ?? []).map((alert) => (
              <Link className="citation" href={`/alerts/${alert.id}`} key={alert.id}>
                <strong>{alert.title}</strong>
                <span>{alert.suggestedAction}</span>
              </Link>
            ))}
          </div>
        </article>

        <article className="panel">
          <h2>Recommended next actions</h2>
          <div className="graph-list">
            {pendingActions.map((action) => (
              <Link className="citation" href={`/actions/${action.id}`} key={action.id}>
                <strong>{action.title}</strong>
                <span>{action.status}</span>
              </Link>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}
