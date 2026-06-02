"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AlertStatus, IntelligenceAlert } from "@/types/company-brain";

export function AlertsControlPanel() {
  const [alerts, setAlerts] = useState<IntelligenceAlert[]>([]);
  const [status, setStatus] = useState<AlertStatus | "all">("all");
  const [isGenerating, setIsGenerating] = useState(false);

  async function loadAlerts() {
    const response = await fetch("/api/alerts", { cache: "no-store" });
    const data = (await response.json()) as { alerts: IntelligenceAlert[] };
    setAlerts(data.alerts);
  }

  async function generateAlerts() {
    setIsGenerating(true);
    await fetch("/api/demo/seed", { method: "POST" });
    await fetch("/api/graph", { method: "POST" });
    const response = await fetch("/api/alerts", { method: "POST" });
    const data = (await response.json()) as { alerts: IntelligenceAlert[] };
    setAlerts(data.alerts);
    setIsGenerating(false);
  }

  async function recalculateRisks() {
    await fetch("/api/risks", { method: "POST" });
  }

  useEffect(() => {
    void loadAlerts();
  }, []);

  const visibleAlerts = useMemo(
    () => (status === "all" ? alerts : alerts.filter((alert) => alert.status === status)),
    [alerts, status],
  );

  return (
    <section className="stack">
      <div className="action-bar">
        <div className="segmented-control" aria-label="Alert status filter">
          {(["all", "open", "acknowledged", "resolved", "dismissed"] as const).map((item) => (
            <button
              className={status === item ? "is-active" : ""}
              key={item}
              onClick={() => setStatus(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="button-row">
          <button className="secondary-button" onClick={() => void recalculateRisks()}>
            Recalculate risk scores
          </button>
          <button
            className="primary-button"
            onClick={() => void generateAlerts()}
            disabled={isGenerating}
          >
            Generate intelligence alerts
          </button>
        </div>
      </div>

      <div className="artifact-list">
        {visibleAlerts.map((alert) => (
          <Link className="artifact-row" href={`/alerts/${alert.id}`} key={alert.id}>
            <div>
              <span className="source-type">{alert.type}</span>
              <h2>{alert.title}</h2>
              <p>{alert.explanation}</p>
            </div>
            <div className="artifact-meta">
              <span className={`severity severity-${alert.severity}`}>{alert.severity}</span>
              <span>{alert.status}</span>
              <span>{Math.round(alert.confidence * 100)}%</span>
            </div>
          </Link>
        ))}
      </div>

      {visibleAlerts.length === 0 ? (
        <div className="empty-state">
          <p>
            Generate alerts to detect unresolved promises, repeated issues, blockers, and risks.
          </p>
        </div>
      ) : null}
    </section>
  );
}
