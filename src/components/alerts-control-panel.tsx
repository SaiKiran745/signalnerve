"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmptyState, FeedbackBanner, LoadingState } from "@/components/premium-ui";
import type { AlertStatus, IntelligenceAlert } from "@/types/company-brain";

export function AlertsControlPanel() {
  const [alerts, setAlerts] = useState<IntelligenceAlert[]>([]);
  const [status, setStatus] = useState<AlertStatus | "all">("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [banner, setBanner] = useState<{
    title: string;
    body?: string;
    tone?: "info" | "success" | "warning" | "error";
  } | null>(null);

  async function loadAlerts() {
    setIsLoading(true);
    try {
      const response = await fetch("/api/alerts", { cache: "no-store" });
      const data = (await response.json()) as { alerts?: IntelligenceAlert[]; error?: string };
      if (response.status === 401) {
        setBanner({ tone: "warning", title: "Please log in", body: "Sign in to view alerts." });
        return;
      }
      if (!response.ok || !data.alerts) {
        setBanner({ tone: "error", title: "Alerts unavailable", body: data.error });
        return;
      }
      setAlerts(data.alerts);
    } catch {
      setBanner({ tone: "error", title: "Alerts unavailable", body: "Try again in a moment." });
    } finally {
      setIsLoading(false);
    }
  }

  async function generateAlerts() {
    setIsGenerating(true);
    setBanner({
      tone: "info",
      title: "Generating intelligence",
      body: "Looking for evidence-backed gaps.",
    });
    try {
      for (const endpoint of ["/api/demo/seed", "/api/graph"]) {
        const response = await fetch(endpoint, { method: "POST" });
        if (response.status === 401) {
          setBanner({
            tone: "warning",
            title: "Please log in",
            body: "Sign in to generate intelligence.",
          });
          return;
        }
        if (!response.ok) {
          setBanner({ tone: "error", title: "Intelligence run failed" });
          return;
        }
      }
      const response = await fetch("/api/alerts", { method: "POST" });
      const data = (await response.json()) as { alerts?: IntelligenceAlert[]; error?: string };
      if (response.status === 401) {
        setBanner({ tone: "warning", title: "Please log in", body: "Sign in to generate alerts." });
        return;
      }
      if (!response.ok || !data.alerts) {
        setBanner({ tone: "error", title: "Intelligence run failed", body: data.error });
        return;
      }
      setAlerts(data.alerts);
      setBanner({
        tone: "success",
        title: "Intelligence ready",
        body: `${data.alerts.length} alerts found.`,
      });
    } catch {
      setBanner({
        tone: "error",
        title: "Intelligence run failed",
        body: "Try again in a moment.",
      });
    } finally {
      setIsGenerating(false);
    }
  }

  async function recalculateRisks() {
    const response = await fetch("/api/risks", { method: "POST" });
    if (response.status === 401) {
      setBanner({ tone: "warning", title: "Please log in", body: "Sign in to recalculate risks." });
      return;
    }
    setBanner({
      tone: response.ok ? "success" : "error",
      title: response.ok ? "Risk scores updated" : "Risk update failed",
    });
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
      {banner ? (
        <FeedbackBanner title={banner.title} body={banner.body} tone={banner.tone} />
      ) : null}
      {isLoading ? <LoadingState label="Loading alerts" /> : null}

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
        <EmptyState
          title="No alerts yet"
          body="Generate intelligence to detect unresolved promises, repeated issues, blockers, and risks."
        />
      ) : null}
    </section>
  );
}
