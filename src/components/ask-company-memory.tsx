"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import type { MemoryQueryResult } from "@/types/company-brain";

const exampleQuestions = [
  "What is going wrong this week?",
  "What actions should I take next?",
  "Which actions are waiting for approval?",
  "Which alerts have proposed actions?",
  "What actions were executed this week?",
  "What should I focus on today?",
  "Run my weekly leadership review.",
  "Which risks have no actions?",
  "Which actions are waiting on me?",
  "Give me a founder-level company update.",
  "Prepare a product planning brief.",
  "What needs my attention?",
  "Which customer promises are at risk?",
  "What work is disconnected from customer value?",
  "Which repeated issues have no owner?",
  "Which decisions have no follow-up?",
  "Which projects are blocked?",
  "What decisions were made this week?",
  "What is blocking engineering?",
  "What customer issues appeared repeatedly?",
  "What changed in the product roadmap?",
  "What promises were made but not followed up?",
  "What are the most common open issues?",
  "Which PRs are connected to customer or product problems?",
  "What work is stale?",
  "What bugs are repeated?",
  "Which issues have no owner?",
  "What changed in this repo recently?",
  "Which closed PRs resolved important issues?",
  "What should the engineering team focus on?",
];

export function AskCompanyMemory() {
  const [question, setQuestion] = useState(exampleQuestions[0] ?? "");
  const [result, setResult] = useState<MemoryQueryResult | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  async function askMemory(nextQuestion = question) {
    setQuestion(nextQuestion);
    setIsAsking(true);
    const response = await fetch("/api/memory/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: nextQuestion }),
    });
    const data = (await response.json()) as MemoryQueryResult;
    setResult(data);
    setIsAsking(false);
  }

  async function seedAndAsk(nextQuestion: string) {
    await fetch("/api/demo/run", { method: "POST" });
    await askMemory(nextQuestion);
  }

  return (
    <section className="ask-layout">
      <div className="panel">
        <label className="field-label" htmlFor="question">
          Question
        </label>
        <textarea
          id="question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          rows={5}
        />
        <div className="action-bar">
          <button className="primary-button" onClick={() => void askMemory()} disabled={isAsking}>
            Ask memory
          </button>
          <button
            className="secondary-button"
            onClick={() => void seedAndAsk(question)}
            disabled={isAsking}
          >
            Run demo and ask
          </button>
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
          {result ? <span className="status-pill">{result.confidence}</span> : null}
        </div>
        {result ? (
          <>
            <p className="answer-text">{result.answer}</p>
            <p className="muted">{result.evidenceLabel}</p>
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
          <p className="muted">Ask a question to retrieve cited evidence from company memory.</p>
        )}
      </div>
    </section>
  );
}

function RelatedList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="stack">
      <h3>{title}</h3>
      <div className="citation-list">{children}</div>
    </div>
  );
}
