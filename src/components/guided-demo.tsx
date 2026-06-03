"use client";

import Link from "next/link";
import { useState } from "react";
import type { CommandCenterSummary } from "@/types/company-brain";

const demoSteps = [
  "Connect sample sources",
  "Ingest company memory",
  "Extract operational graph",
  "Detect risks and alerts",
  "Generate operating report",
  "Propose actions",
  "Approve and execute one simulation action",
  "Show audit trail",
];

export function GuidedDemo() {
  const [summary, setSummary] = useState<CommandCenterSummary | null>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  async function runDemo() {
    setIsRunning(true);
    setSummary(null);

    for (let index = 0; index < demoSteps.length; index += 1) {
      setActiveStep(index);
      await new Promise((resolve) => setTimeout(resolve, 180));
    }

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
    setActiveStep(demoSteps.length - 1);
    setIsRunning(false);
  }

  return (
    <section className="stack">
      <div className="action-bar">
        <button className="primary-button" disabled={isRunning} onClick={() => void runDemo()}>
          Run SignalNerve Demo
        </button>
        <Link className="secondary-button" href="/demo/script">
          Demo script
        </Link>
        <span className="status-pill">Demo data only</span>
      </div>
      {authMessage ? (
        <article className="panel warning-panel">
          <h2>{authMessage}</h2>
          <Link className="secondary-button" href="/login">
            Log in
          </Link>
        </article>
      ) : null}

      <div className="detail-grid">
        <article className="panel">
          <h2>Guided flow</h2>
          <div className="graph-list">
            {demoSteps.map((step, index) => (
              <div className="citation" key={step}>
                <strong>
                  {index + 1}. {step}
                </strong>
                <span>
                  {summary && index <= activeStep
                    ? "Complete"
                    : isRunning && index === activeStep
                      ? "Running"
                      : "Waiting"}
                </span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <h2>Why this is not enterprise search</h2>
          <p>
            Search returns documents. SignalNerve turns source activity into memory, graph-backed
            risks, operating reports, recommended actions, approval workflows, and an audit trail.
          </p>
          <p className="muted">
            The demo uses labeled sample data, while preserving the same memory, graph,
            intelligence, action, workflow, and audit paths used by the app.
          </p>
        </article>
      </div>

      {summary?.demoNarrative ? (
        <article className="panel">
          <h2>Demo summary</h2>
          <div className="dashboard-grid">
            {Object.entries(summary.demoNarrative).map(([label, value]) => (
              <div className="citation" key={label}>
                <strong>{label}</strong>
                <span>{value}</span>
              </div>
            ))}
          </div>
          <div className="action-bar">
            <Link className="secondary-button" href="/command-center">
              Open command center
            </Link>
            <Link className="secondary-button" href="/activity">
              View audit trail
            </Link>
            <Link className="secondary-button" href="/actions">
              Review actions
            </Link>
          </div>
        </article>
      ) : null}
    </section>
  );
}
