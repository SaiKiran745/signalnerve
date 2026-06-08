"use client";

import { useEffect, useState } from "react";
import type { Route } from "next";
import { ActionCard, EmptyState, FeedbackBanner, LoadingState } from "@/components/premium-ui";
import type { ProposedAction } from "@/types/company-brain";

export function ActionsControlPanel({
  mockActionsEnabled = true,
  demoEnabled = false,
}: {
  mockActionsEnabled?: boolean;
  demoEnabled?: boolean;
}) {
  const [actions, setActions] = useState<ProposedAction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProposing, setIsProposing] = useState(false);
  const [banner, setBanner] = useState<{
    title: string;
    body?: string;
    tone?: "info" | "success" | "warning" | "error";
  } | null>(null);

  async function loadActions() {
    setIsLoading(true);
    try {
      const response = await fetch("/api/actions", { cache: "no-store" });
      const data = (await response.json()) as { actions?: ProposedAction[]; error?: string };
      if (response.status === 401) {
        setBanner({ tone: "warning", title: "Please log in", body: "Sign in to review actions." });
        return;
      }
      if (!response.ok || !data.actions) {
        setBanner({ tone: "error", title: "Actions unavailable", body: data.error });
        return;
      }
      setActions(data.actions);
    } catch {
      setBanner({ tone: "error", title: "Actions unavailable", body: "Try again in a moment." });
    } finally {
      setIsLoading(false);
    }
  }

  async function proposeActions() {
    setIsProposing(true);
    setBanner({
      tone: "info",
      title: "Generating recommendations",
      body: "Finding evidence-backed actions for current risks.",
    });
    try {
      const endpoints = [
        ...(demoEnabled ? ["/api/demo/seed"] : []),
        "/api/graph",
        "/api/alerts",
        "/api/risks",
      ];
      for (const endpoint of endpoints) {
        const response = await fetch(endpoint, { method: "POST" });
        if (response.status === 401) {
          setBanner({
            tone: "warning",
            title: "Please log in",
            body: "Sign in to generate recommendations.",
          });
          return;
        }
        if (!response.ok) {
          setBanner({ tone: "error", title: "Recommendation run failed" });
          return;
        }
      }
      const response = await fetch("/api/actions", { method: "POST" });
      const data = (await response.json()) as { actions?: ProposedAction[]; error?: string };
      if (response.status === 401) {
        setBanner({
          tone: "warning",
          title: "Please log in",
          body: "Sign in to generate recommendations.",
        });
        return;
      }
      if (!response.ok || !data.actions) {
        setBanner({ tone: "error", title: "Recommendation run failed", body: data.error });
        return;
      }
      setActions(data.actions);
      setBanner({
        tone: "success",
        title: "Recommendations ready",
        body: `${data.actions.length} actions are ready to review.`,
      });
    } catch {
      setBanner({
        tone: "error",
        title: "Recommendation run failed",
        body: "Try again in a moment.",
      });
    } finally {
      setIsProposing(false);
    }
  }

  useEffect(() => {
    void loadActions();
  }, []);

  const waiting = actions.filter((action) => action.status === "pending_approval");
  const ready = actions.filter((action) => action.status === "approved");
  const executed = actions.filter((action) => action.status === "executed");
  const rejected = actions.filter((action) => action.status === "rejected");
  const failed = actions.filter((action) => action.status === "failed");

  return (
    <section className="stack">
      <div className="action-bar">
        {mockActionsEnabled ? (
          <span className="status-pill">Simulation mode: no external tool will be changed</span>
        ) : (
          <span className="status-pill">Approval required before execution</span>
        )}
        <button
          className="primary-button"
          disabled={isProposing}
          onClick={() => void proposeActions()}
        >
          Generate recommendations
        </button>
      </div>
      {banner ? (
        <FeedbackBanner title={banner.title} body={banner.body} tone={banner.tone} />
      ) : null}
      {isLoading ? <LoadingState label="Loading action queue" /> : null}

      {actions.length === 0 ? (
        <EmptyState
          title="No actions waiting"
          body="Generate intelligence to find recommended actions."
        />
      ) : null}

      <ActionSection title="Waiting for approval" actions={waiting} />
      <ActionSection title="Ready to execute" actions={ready} />
      <ActionSection title="Executed" actions={executed} />
      <ActionSection title="Rejected" actions={rejected} />
      <ActionSection title="Failed" actions={failed} />
    </section>
  );
}

function ActionSection({ title, actions }: { title: string; actions: ProposedAction[] }) {
  if (!actions.length) {
    return null;
  }

  return (
    <article className="panel">
      <div className="row-between">
        <h2>{title}</h2>
        <span className="status-pill">{actions.length}</span>
      </div>
      <div className="artifact-list action-list">
        {actions.map((action) => (
          <ActionCard
            title={action.title}
            body={action.description}
            status={action.status}
            href={`/actions/${action.id}` as Route}
            key={action.id}
          />
        ))}
      </div>
    </article>
  );
}
