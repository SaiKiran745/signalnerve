"use client";

import { useState } from "react";
import type { AgentTask, MemoryQueryResult } from "@/types/company-brain";

const tasks: Array<{ id: AgentTask; label: string }> = [
  { id: "prepare_weekly_company_update", label: "Prepare weekly company update" },
  { id: "find_customer_risks", label: "Find customer risks" },
  { id: "prepare_product_planning_brief", label: "Prepare product planning brief" },
  { id: "summarize_sprint_blockers", label: "Summarize sprint blockers" },
  {
    id: "turn_customer_feedback_into_roadmap_candidates",
    label: "Turn customer feedback into roadmap candidates",
  },
  { id: "investigate_project_delay", label: "Investigate why a project is delayed" },
  { id: "prepare_customer_account_brief", label: "Prepare customer account brief" },
  { id: "propose_actions_for_unresolved_alerts", label: "Propose actions for unresolved alerts" },
];

export function AgentWorkspace() {
  const [task, setTask] = useState<AgentTask>(tasks[0]?.id ?? "prepare_weekly_company_update");
  const [result, setResult] = useState<MemoryQueryResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  async function runTask() {
    setIsRunning(true);
    const response = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task }),
    });
    setResult((await response.json()) as MemoryQueryResult);
    setIsRunning(false);
  }

  return (
    <section className="ask-layout">
      <article className="panel">
        <label className="field-label" htmlFor="task">
          Operating task
        </label>
        <select
          className="search-input"
          id="task"
          value={task}
          onChange={(event) => setTask(event.target.value as AgentTask)}
        >
          {tasks.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <div className="action-bar">
          <button className="primary-button" disabled={isRunning} onClick={() => void runTask()}>
            Run agent task
          </button>
          <span className="muted">Agent tasks can propose actions but never execute them.</span>
        </div>
      </article>
      <article className="panel">
        <h2>Evidence-backed result</h2>
        {result ? (
          <>
            <p className="answer-text">{result.answer}</p>
            <p className="muted">{result.evidenceLabel}</p>
            <div className="citation-list">
              {result.citations.map((citation, index) => (
                <a className="citation" href={citation.url} key={`${citation.artifactId}-${index}`}>
                  <strong>{citation.title}</strong>
                  <span>{citation.quote}</span>
                </a>
              ))}
            </div>
          </>
        ) : (
          <p className="muted">Choose an operating task to generate a workflow-backed answer.</p>
        )}
      </article>
    </section>
  );
}
