"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { ActionStatus, ProposedAction } from "@/types/company-brain";

export function ActionsControlPanel() {
  const [actions, setActions] = useState<ProposedAction[]>([]);
  const [status, setStatus] = useState<ActionStatus | "all">("all");
  const [isProposing, setIsProposing] = useState(false);

  async function loadActions() {
    const response = await fetch("/api/actions", { cache: "no-store" });
    const data = (await response.json()) as { actions: ProposedAction[] };
    setActions(data.actions);
  }

  async function proposeActions() {
    setIsProposing(true);
    await fetch("/api/demo/seed", { method: "POST" });
    await fetch("/api/graph", { method: "POST" });
    await fetch("/api/alerts", { method: "POST" });
    await fetch("/api/risks", { method: "POST" });
    const response = await fetch("/api/actions", { method: "POST" });
    const data = (await response.json()) as { actions: ProposedAction[] };
    setActions(data.actions);
    setIsProposing(false);
  }

  useEffect(() => {
    void loadActions();
  }, []);

  const visibleActions = useMemo(
    () => (status === "all" ? actions : actions.filter((action) => action.status === status)),
    [actions, status],
  );

  return (
    <section className="stack">
      <div className="action-bar">
        <div className="segmented-control" aria-label="Action status filter">
          {(["all", "pending_approval", "approved", "executed", "rejected", "failed"] as const).map(
            (item) => (
              <button
                className={status === item ? "is-active" : ""}
                key={item}
                onClick={() => setStatus(item)}
              >
                {item}
              </button>
            ),
          )}
        </div>
        <button
          className="primary-button"
          disabled={isProposing}
          onClick={() => void proposeActions()}
        >
          Propose safe actions
        </button>
      </div>

      <div className="artifact-list">
        {visibleActions.map((action) => (
          <Link className="artifact-row" href={`/actions/${action.id}`} key={action.id}>
            <div>
              <span className="source-type">{action.type}</span>
              <h2>{action.title}</h2>
              <p>{action.description}</p>
            </div>
            <div className="artifact-meta">
              <span>{action.status}</span>
              <span>{action.targetIntegration}</span>
              <span>{Math.round(action.confidence * 100)}%</span>
            </div>
          </Link>
        ))}
      </div>

      {visibleActions.length === 0 ? (
        <div className="empty-state">
          <p>
            Propose actions after alerts and risk scores exist. No action executes without approval.
          </p>
        </div>
      ) : null}
    </section>
  );
}
