"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { OperatingWorkflow, OperatingWorkflowRun, WorkflowType } from "@/types/company-brain";

export function WorkflowsPanel() {
  const [workflows, setWorkflows] = useState<OperatingWorkflow[]>([]);
  const [runs, setRuns] = useState<OperatingWorkflowRun[]>([]);
  const [isRunning, setIsRunning] = useState<string>("");

  async function load() {
    const response = await fetch("/api/workflows", { cache: "no-store" });
    const data = (await response.json()) as {
      workflows: OperatingWorkflow[];
      runs: OperatingWorkflowRun[];
    };
    setWorkflows(data.workflows);
    setRuns(data.runs);
  }

  async function runWorkflow(type: WorkflowType) {
    setIsRunning(type);
    const response = await fetch("/api/workflows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workflowType: type }),
    });
    const data = (await response.json()) as { run: OperatingWorkflowRun };
    setRuns((current) => [data.run, ...current]);
    setIsRunning("");
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <section className="stack">
      <div className="source-grid">
        {workflows.map((workflow) => (
          <article className="panel" key={workflow.id}>
            <span className="source-type">{workflow.type}</span>
            <h2>{workflow.title}</h2>
            <p>{workflow.description}</p>
            <div className="button-row">
              <Link className="secondary-button" href={`/workflows/${workflow.id}`}>
                Details
              </Link>
              <button
                className="primary-button"
                disabled={isRunning === workflow.type}
                onClick={() => void runWorkflow(workflow.type)}
              >
                Run workflow
              </button>
            </div>
          </article>
        ))}
      </div>

      <article className="panel">
        <h2>Recent workflow runs</h2>
        <div className="graph-list">
          {runs.map((run) => (
            <Link className="citation" href={`/workflows/runs/${run.id}`} key={run.id}>
              <strong>{run.title}</strong>
              <span>{run.brief}</span>
            </Link>
          ))}
        </div>
      </article>
    </section>
  );
}
