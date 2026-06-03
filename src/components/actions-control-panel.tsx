"use client";

import { useEffect, useState } from "react";
import type { Route } from "next";
import { ActionCard, EmptyState } from "@/components/premium-ui";
import type { ProposedAction } from "@/types/company-brain";

export function ActionsControlPanel({
  mockActionsEnabled = true,
}: {
  mockActionsEnabled?: boolean;
}) {
  const [actions, setActions] = useState<ProposedAction[]>([]);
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
