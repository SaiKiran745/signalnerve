"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import {
  EmptyState,
  FeedbackBanner,
  InsightCard,
  LoadingState,
  MetricCard,
  RiskBadge,
  TimelineItem,
} from "@/components/premium-ui";
import type { CommandCenterSummary } from "@/types/company-brain";

export function CommandCenter({ demoEnabled = true }: { demoEnabled?: boolean }) {
  const [summary, setSummary] = useState<CommandCenterSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [banner, setBanner] = useState<{
    title: string;
    body?: string;
    tone?: "success" | "error" | "info";
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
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
    } catch {
      setBanner({
        tone: "error",
        title: "Command Center unavailable",
        body: "Refresh or try again in a moment.",
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function runDemo() {
    setIsRunning(true);
    setBanner({
      tone: "info",
      title: "Building sample workspace",
      body: "Creating memory, graph, risks, actions, and audit trail.",
    });
    try {
      const response = await fetch("/api/demo/run", { method: "POST" });
      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        commandCenter?: CommandCenterSummary;
      };
      if (response.status === 401) {
        setAuthMessage("Please log in to run the demo.");
        setBanner(null);
      } else if (!response.ok || !data.commandCenter) {
        setAuthMessage(data.error ?? "Unable to run the demo.");
        setBanner({ tone: "error", title: "Demo could not run", body: data.error });
      } else {
        setAuthMessage("");
        setSummary(data.commandCenter);
        setBanner({
          tone: "success",
          title: "Demo workspace ready",
          body: "Review risks, approvals, and the audit trail.",
        });
      }
    } catch {
      setBanner({
        tone: "error",
        title: "Demo could not run",
        body: "Check your connection and try again.",
      });
    } finally {
      setIsRunning(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <section className="stack">
      {demoEnabled ? (
        <div className="action-bar command-bar">
          <button className="primary-button" disabled={isRunning} onClick={() => void runDemo()}>
            Run SignalNerve Demo
          </button>
          <span className="muted">
            {isRunning ? "Building workspace..." : "Guided sample data"}
          </span>
        </div>
      ) : null}
      {banner ? (
        <FeedbackBanner title={banner.title} body={banner.body} tone={banner.tone} />
      ) : null}
      {authMessage ? (
        <article className="panel warning-panel">
          <h2>{authMessage}</h2>
          <Link className="secondary-button" href="/login">
            Log in
          </Link>
        </article>
      ) : null}
      {isLoading ? <LoadingState label="Loading command center" /> : null}

      <div className="dashboard-grid">
        <MetricCard
          label="Company health"
          value={summary?.health.score ?? 0}
          detail={
            summary?.health.summary ?? "Connect a source to create your first operating view."
          }
        />
        <MetricCard
          label="Risks need attention"
          value={summary?.activeAlerts.length ?? 0}
          detail="Active intelligence with evidence."
        />
        <MetricCard
          label="Waiting for approval"
          value={summary?.pendingActions.length ?? 0}
          detail="Human-reviewed actions only."
        />
      </div>

      <div className="detail-grid">
        <Panel title="Active intelligence">
          {(summary?.activeAlerts ?? []).length ? (
            (summary?.activeAlerts ?? [])
              .slice(0, 3)
              .map((alert) => (
                <InsightCard
                  title={alert.title}
                  body={alert.suggestedAction}
                  href={`/alerts/${alert.id}` as Route}
                  key={alert.id}
                />
              ))
          ) : (
            <EmptyState
              title="No active risks yet"
              body="Connect a source and generate intelligence to surface what needs attention."
            />
          )}
        </Panel>

        <Panel title="Highest risks">
          {(summary?.highestRisks ?? []).slice(0, 3).map((risk) => (
            <div className="citation insight-card" key={risk.id}>
              <RiskBadge level={risk.level} />
              <strong>{risk.subjectName}</strong>
              <span>{risk.reason}</span>
            </div>
          ))}
        </Panel>

        <Panel title="Pending action approvals">
          {(summary?.pendingActions ?? []).length ? (
            (summary?.pendingActions ?? [])
              .slice(0, 3)
              .map((action) => (
                <InsightCard
                  title={action.title}
                  body={action.previewOutput.split("\n")[0] ?? "Review preview"}
                  href={`/actions/${action.id}` as Route}
                  key={action.id}
                />
              ))
          ) : (
            <EmptyState
              title="No approvals waiting"
              body="Generate intelligence to find recommended actions."
            />
          )}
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

      <article className="panel">
        <h2>Recent activity</h2>
        <div className="timeline">
          {(summary?.activity ?? []).map((event) => (
            <TimelineItem
              title={event.action}
              detail={event.subjectType}
              time={new Date(event.createdAt).toLocaleString()}
              key={event.id}
            />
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
