"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import {
  EmptyState,
  FeedbackBanner,
  InsightCard,
  LoadingState,
  PageSection,
  TimelineItem,
} from "@/components/premium-ui";
import type { CommandCenterSummary, ProposedAction } from "@/types/company-brain";

export function CommandCenter({
  demoEnabled = true,
  hideDemoDataFromAsk = false,
}: {
  demoEnabled?: boolean;
  hideDemoDataFromAsk?: boolean;
}) {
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

  const realMode = !demoEnabled || hideDemoDataFromAsk;
  const visiblePendingActions = realMode
    ? (summary?.pendingActions ?? []).filter((action) => !isDemoAction(action))
    : (summary?.pendingActions ?? []);
  const visibleRecommendedActions = realMode
    ? (summary?.recommendedNextActions ?? []).filter((action) => !isDemoAction(action))
    : (summary?.recommendedNextActions ?? []);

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

      <article className="panel health-hero">
        <span className="eyebrow">Company Health Score</span>
        <strong>{summary?.health.score ?? 0}</strong>
        <p>{summary?.health.summary ?? "Connect a source to create your first operating view."}</p>
      </article>

      <div className="command-modules">
        <Module
          title="Memory"
          body="Browse captured company knowledge."
          value={
            (summary?.recentDecisions.length ?? 0) +
            (summary?.blockedProjects.length ?? 0) +
            (summary?.unresolvedPromises.length ?? 0) +
            (summary?.repeatedCustomerIssues.length ?? 0)
          }
          href="/memory"
        />
        <Module
          title="Intelligence"
          body="Review risks, alerts, and weekly intelligence."
          value={summary?.activeAlerts.length ?? 0}
          href="/intelligence"
        />
        <Module
          title="Actions"
          body="Approve or reject recommended actions."
          value={visiblePendingActions.length}
          href="/actions"
        />
        <Module
          title="Workflows"
          body="Run operating workflows."
          value={summary?.latestReport ? 1 : 0}
          href="/workflows"
        />
      </div>

      <PageSection title="Explore company context">
        <div className="command-modules context-modules">
          <ContextCard title="Memory" body="Browse captured company knowledge." href="/memory" />
          <ContextCard
            title="Graph"
            body="See relationships between work, decisions, people, and code."
            href="/graph"
          />
          <ContextCard
            title="Activity"
            body="Review audit trail and system activity."
            href="/activity"
          />
          <ContextCard
            title="Trust"
            body="Understand source access, citations, approvals, and deletion."
            href="/trust"
          />
        </div>
      </PageSection>

      <div className="detail-grid">
        <Panel title="Recent activity">
          {(summary?.activity ?? []).length ? (
            <div className="timeline">
              {(summary?.activity ?? []).slice(0, 6).map((event) => (
                <TimelineItem
                  title={event.action}
                  detail={event.subjectType}
                  time={new Date(event.createdAt).toLocaleString()}
                  key={event.id}
                />
              ))}
            </div>
          ) : (
            <EmptyState title="No activity yet" body="Connect a source to begin the audit trail." />
          )}
        </Panel>

        <Panel title="Recommended next actions">
          {visibleRecommendedActions.length || visiblePendingActions.length ? (
            (visibleRecommendedActions.length ? visibleRecommendedActions : visiblePendingActions)
              .slice(0, 3)
              .map((action) => (
                <InsightCard
                  title={action.title}
                  body={action.previewOutput.split("\n")[0] ?? "Review preview"}
                  href={`/actions/${action.id}` as Route}
                  key={action.id}
                />
              ))
          ) : !realMode && (summary?.activeAlerts ?? []).length ? (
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
              title={realMode ? "No real actions yet" : "Your organization is clear"}
              body={
                realMode
                  ? "Connect sources and generate intelligence."
                  : "Review intelligence when new work lands."
              }
              action={
                <Link className="secondary-button" href={realMode ? "/sources" : "/intelligence"}>
                  {realMode ? "Open sources" : "Review intelligence"}
                </Link>
              }
            />
          )}
        </Panel>
      </div>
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

function Module({
  title,
  body,
  value,
  href,
}: {
  title: string;
  body: string;
  value: number;
  href: string;
}) {
  return (
    <Link className="panel module-card" href={href as Route}>
      <span className="metric">{value}</span>
      <strong>{title}</strong>
      <span>{body}</span>
    </Link>
  );
}

function ContextCard({ title, body, href }: { title: string; body: string; href: string }) {
  return (
    <Link className="panel context-card" href={href as Route}>
      <strong>{title}</strong>
      <span>{body}</span>
    </Link>
  );
}

function isDemoAction(action: ProposedAction) {
  const target = action.targetIntegration.toLowerCase();
  return (
    target.endsWith("-demo") ||
    target.includes("demo") ||
    action.title.toLowerCase().includes("[demo]") ||
    action.previewOutput.toLowerCase().includes("[demo]")
  );
}
