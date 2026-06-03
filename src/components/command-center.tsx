"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import type { CommandCenterSummary } from "@/types/company-brain";

export function CommandCenter() {
  const [summary, setSummary] = useState<CommandCenterSummary | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  async function load() {
    const response = await fetch("/api/command-center", { cache: "no-store" });
    const data = (await response.json()) as {
      ok?: boolean;
      error?: string;
      commandCenter?: CommandCenterSummary;
    };
    if (response.status === 401) {
      setAuthMessage("Please log in to view the command center.");
      return;
    }
    if (!response.ok || !data.commandCenter) {
      setAuthMessage(data.error ?? "Unable to load the command center.");
      return;
    }
    setAuthMessage("");
    setSummary(data.commandCenter);
  }

  async function runDemo() {
    setIsRunning(true);
    const response = await fetch("/api/demo/run", { method: "POST" });
    const data = (await response.json()) as {
      ok?: boolean;
      error?: string;
      commandCenter?: CommandCenterSummary;
    };
    if (response.status === 401) {
      setAuthMessage("Please log in to run the demo.");
    } else if (!response.ok || !data.commandCenter) {
      setAuthMessage(data.error ?? "Unable to run the demo.");
    } else {
      setAuthMessage("");
      setSummary(data.commandCenter);
    }
    setIsRunning(false);
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <section className="stack">
      <div className="action-bar">
        <button className="primary-button" disabled={isRunning} onClick={() => void runDemo()}>
          Run Company Brain Demo
        </button>
        <span className="muted">
          {isRunning ? "Running demo..." : "Demo mode uses labeled mock company data."}
        </span>
      </div>
      {authMessage ? (
        <article className="panel warning-panel">
          <h2>{authMessage}</h2>
          <Link className="secondary-button" href="/login">
            Log in
          </Link>
        </article>
      ) : null}

      <div className="dashboard-grid">
        <article className="panel">
          <span className="metric">{summary?.health.score ?? 0}</span>
          <h2>Company health</h2>
          <p>{summary?.health.summary ?? "Run the demo to generate an operating summary."}</p>
        </article>
        <article className="panel">
          <span className="metric">{summary?.activeAlerts.length ?? 0}</span>
          <h2>Needs attention</h2>
          <p>Active intelligence alerts backed by source evidence.</p>
        </article>
        <article className="panel">
          <span className="metric">{summary?.pendingActions.length ?? 0}</span>
          <h2>Pending approvals</h2>
          <p>Safe actions waiting for a human decision.</p>
        </article>
      </div>

      <div className="detail-grid">
        <Panel title="Active intelligence">
          {(summary?.activeAlerts ?? []).map((alert) => (
            <Link className="citation" href={`/alerts/${alert.id}`} key={alert.id}>
              <strong>{alert.title}</strong>
              <span>{alert.suggestedAction}</span>
            </Link>
          ))}
        </Panel>

        <Panel title="Highest risks">
          {(summary?.highestRisks ?? []).map((risk) => (
            <div className="citation" key={risk.id}>
              <strong>
                {risk.subjectName}: {risk.level}
              </strong>
              <span>{risk.reason}</span>
            </div>
          ))}
        </Panel>

        <Panel title="Pending action approvals">
          {(summary?.pendingActions ?? []).map((action) => (
            <Link className="citation" href={`/actions/${action.id}`} key={action.id}>
              <strong>{action.title}</strong>
              <span>{action.previewOutput.split("\n")[0]}</span>
            </Link>
          ))}
        </Panel>

        <Panel title="Operating signals">
          <Signal
            label="Recent decisions"
            value={summary?.recentDecisions.length ?? 0}
            href="/graph"
          />
          <Signal
            label="Blocked projects"
            value={summary?.blockedProjects.length ?? 0}
            href="/roles/engineering"
          />
          <Signal
            label="Unresolved promises"
            value={summary?.unresolvedPromises.length ?? 0}
            href="/roles/customer-success"
          />
          <Signal
            label="Repeated issues"
            value={summary?.repeatedCustomerIssues.length ?? 0}
            href="/roles/support"
          />
        </Panel>
      </div>

      {summary?.demoNarrative ? (
        <article className="panel">
          <h2>Demo narrative</h2>
          <div className="graph-list">
            {Object.entries(summary.demoNarrative).map(([label, value]) => (
              <div className="citation" key={label}>
                <strong>{label}</strong>
                <span>{value}</span>
              </div>
            ))}
          </div>
        </article>
      ) : null}

      <article className="panel">
        <h2>Activity timeline</h2>
        <div className="graph-list">
          {(summary?.activity ?? []).map((event) => (
            <div className="citation" key={event.id}>
              <strong>{event.action}</strong>
              <span>
                {event.subjectType} {event.subjectId ? `#${event.subjectId}` : ""} ·{" "}
                {new Date(event.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="panel">
      <h2>{title}</h2>
      <div className="graph-list">{children}</div>
    </article>
  );
}

function Signal({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link className="citation" href={href as Route}>
      <strong>{label}</strong>
      <span>{value}</span>
    </Link>
  );
}
