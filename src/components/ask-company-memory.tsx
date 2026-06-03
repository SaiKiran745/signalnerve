"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { CommandInput, EmptyState, EvidenceChip } from "@/components/premium-ui";
import type { MemoryQueryResult } from "@/types/company-brain";

const exampleQuestions = [
  "What changed this week?",
  "What needs my attention?",
  "Which work is stale?",
  "What should the engineering team focus on?",
  "Which risks have no owner?",
  "Prepare a founder update.",
];

export function AskCompanyMemory({ demoEnabled = true }: { demoEnabled?: boolean }) {
  const [question, setQuestion] = useState(exampleQuestions[0] ?? "");
  const [result, setResult] = useState<MemoryQueryResult | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function askMemory(nextQuestion = question) {
    setQuestion(nextQuestion);
    setIsAsking(true);
    setErrorMessage("");
    const response = await fetch("/api/memory/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: nextQuestion }),
    });
    const data = (await response.json()) as MemoryQueryResult & { error?: string };
    if (!response.ok) {
      setResult(null);
      setErrorMessage(data.error ?? "Unable to answer right now.");
      setIsAsking(false);
      return;
    }
    setResult(data);
    setIsAsking(false);
  }

  async function seedAndAsk(nextQuestion: string) {
    if (demoEnabled) {
      await fetch("/api/demo/run", { method: "POST" });
    }
    await askMemory(nextQuestion);
  }

  return (
    <section className="ask-layout">
      <div className="panel ask-command-panel">
        <label className="field-label" htmlFor="question">
          Ask
        </label>
        <CommandInput
          value={question}
          onChange={setQuestion}
          placeholder="Ask what changed, what is blocked, or what needs attention."
        />
        <div className="action-bar">
          <button className="primary-button" onClick={() => void askMemory()} disabled={isAsking}>
            Ask SignalNerve
          </button>
          {demoEnabled ? (
            <button
              className="secondary-button"
              onClick={() => void seedAndAsk(question)}
              disabled={isAsking}
            >
              Load sample answer
            </button>
          ) : null}
        </div>
        <div className="example-list">
          {exampleQuestions.map((example) => (
            <button
              className="text-button"
              key={example}
              onClick={() => void seedAndAsk(example)}
              disabled={isAsking}
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="row-between">
          <h2>Answer</h2>
          {result ? <EvidenceChip label={friendlyEvidence(result.confidence)} /> : null}
        </div>
        {errorMessage ? (
          <EmptyState title="Unable to answer" body={errorMessage} />
        ) : result ? (
          <>
            <p className="answer-text">{result.answer}</p>
            <details className="disclosure">
              <summary>Evidence details</summary>
              <p className="muted">{result.evidenceLabel}</p>
            </details>
            {result.relatedActions?.length ? (
              <RelatedList title="Related actions">
                {result.relatedActions.map((action) => (
                  <a className="citation" href={`/actions/${action.id}`} key={action.id}>
                    <strong>{action.title}</strong>
                    <span>{action.status}</span>
                  </a>
                ))}
              </RelatedList>
            ) : null}
            {result.relatedAlerts?.length ? (
              <RelatedList title="Related alerts">
                {result.relatedAlerts.map((alert) => (
                  <a className="citation" href={`/alerts/${alert.id}`} key={alert.id}>
                    <strong>{alert.title}</strong>
                    <span>{alert.severity}</span>
                  </a>
                ))}
              </RelatedList>
            ) : null}
            {result.relatedRisks?.length ? (
              <RelatedList title="Related risks">
                {result.relatedRisks.map((risk) => (
                  <div className="citation" key={risk.id}>
                    <strong>
                      {risk.subjectName}: {risk.level}
                    </strong>
                    <span>{risk.reason}</span>
                  </div>
                ))}
              </RelatedList>
            ) : null}
            <div className="citation-list">
              {result.citations.map((citation, index) => (
                <a
                  className="citation"
                  href={citation.url}
                  key={`${citation.artifactId}-${citation.chunkId ?? "artifact"}-${index}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <strong>
                    {citation.sourceType}: {citation.title}
                  </strong>
                  <span>{citation.quote}</span>
                </a>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            title="Ask your first operating question"
            body="Ask SignalNerve what changed, what is blocked, or what needs attention."
          />
        )}
      </div>
    </section>
  );
}

function friendlyEvidence(confidence: MemoryQueryResult["confidence"]) {
  if (confidence === "high") {
    return "Strong evidence";
  }

  if (confidence === "medium") {
    return "Some evidence";
  }

  return "Needs review";
}

function RelatedList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="stack">
      <h3>{title}</h3>
      <div className="citation-list">{children}</div>
    </div>
  );
}
