"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  CommandInput,
  EmptyState,
  EvidenceChip,
  FeedbackBanner,
  LoadingState,
} from "@/components/premium-ui";
import type {
  MemoryQueryResult,
  QuerySourceScope,
  SourceConnectionView,
} from "@/types/company-brain";

const exampleQuestions = [
  "What changed this week?",
  "What needs my attention?",
  "Which work is stale?",
  "What should the engineering team focus on?",
  "Which risks have no owner?",
  "Prepare a founder update.",
];

const repoQuestions = [
  "What does this repo contain?",
  "What changed recently in this repo?",
  "Which issues are stale?",
  "Which PRs changed important parts of the product?",
  "What should engineering focus on?",
];

export function AskCompanyMemory({
  demoEnabled = true,
  hideDemoData = false,
}: {
  demoEnabled?: boolean;
  hideDemoData?: boolean;
}) {
  const [question, setQuestion] = useState(exampleQuestions[0] ?? "");
  const [sourceScope, setSourceScope] = useState<QuerySourceScope>("all");
  const [connectedRepo, setConnectedRepo] = useState("");
  const [hasRealGitHub, setHasRealGitHub] = useState(false);
  const [result, setResult] = useState<MemoryQueryResult | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [banner, setBanner] = useState<{
    title: string;
    body?: string;
    tone?: "info" | "success" | "warning" | "error";
  } | null>(null);

  async function askMemory(nextQuestion = question) {
    setQuestion(nextQuestion);
    setIsAsking(true);
    setErrorMessage("");
    const nextSourceScope = effectiveSourceScope(nextQuestion, sourceScope, hasRealGitHub);
    setSourceScope(nextSourceScope);
    setBanner({
      tone: "info",
      title: "Searching company memory",
      body: "Collecting cited evidence.",
    });
    try {
      const response = await fetch("/api/memory/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: nextQuestion, sourceScope: nextSourceScope }),
      });
      const data = (await response.json()) as MemoryQueryResult & { error?: string };
      if (response.status === 401) {
        setResult(null);
        setErrorMessage("Please log in to ask SignalNerve.");
        setBanner({ tone: "warning", title: "Please log in", body: "Sign in to ask questions." });
        return;
      }
      if (!response.ok) {
        setResult(null);
        setErrorMessage(data.error ?? "Unable to answer right now.");
        setBanner({ tone: "error", title: "Unable to answer", body: data.error });
        return;
      }
      setResult(data);
      setBanner({
        tone: "success",
        title: "Answer ready",
        body: `${data.citations.length} citations included.`,
      });
    } catch {
      setResult(null);
      setErrorMessage("Unable to answer right now.");
      setBanner({ tone: "error", title: "Unable to answer", body: "Try again in a moment." });
    } finally {
      setIsAsking(false);
    }
  }

  async function seedAndAsk(nextQuestion: string) {
    if (demoEnabled) {
      const response = await fetch("/api/demo/run", { method: "POST" });
      if (response.status === 401) {
        setErrorMessage("Please log in to load a sample answer.");
        setBanner({ tone: "warning", title: "Please log in", body: "Sign in to run the demo." });
        return;
      }
    }
    await askMemory(nextQuestion);
  }

  async function loadSourceContext() {
    try {
      const response = await fetch("/api/sources", { cache: "no-store" });
      const data = (await response.json()) as {
        connections?: SourceConnectionView[];
      };
      const githubConnection = data.connections?.find(
        (connection) => connection.sourceType === "GITHUB",
      );
      const repository = firstRepository(githubConnection);
      const isReal =
        githubConnection?.integrationMode === "real" ||
        githubConnection?.integrationMode === "real-ready";
      setConnectedRepo(repository);
      setHasRealGitHub(Boolean(isReal && githubConnection?.artifactCount));
      if (isReal && githubConnection?.artifactCount) {
        setSourceScope("current_repo");
      }
    } catch {
      setConnectedRepo("");
    }
  }

  useEffect(() => {
    void loadSourceContext();
  }, []);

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
        <label className="field-label">
          Source
          <select
            value={sourceScope}
            onChange={(event) => setSourceScope(event.target.value as QuerySourceScope)}
          >
            <option value="all">All sources</option>
            <option value="current_repo">Current repo</option>
            <option value="real_github">Real GitHub</option>
            {demoEnabled && !hideDemoData ? <option value="demo">Demo data</option> : null}
          </select>
        </label>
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
          {[...(hasRealGitHub ? repoQuestions : []), ...exampleQuestions].map((example) => (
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
          <div className="button-row">
            {result?.sourceScopeLabel ? <EvidenceChip label={result.sourceScopeLabel} /> : null}
            {connectedRepo ? <EvidenceChip label={connectedRepo} /> : null}
            {result ? <EvidenceChip label={friendlyEvidence(result.confidence)} /> : null}
          </div>
        </div>
        {banner ? (
          <FeedbackBanner title={banner.title} body={banner.body} tone={banner.tone} />
        ) : null}
        {isAsking ? <LoadingState label="Reading evidence" /> : null}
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

function effectiveSourceScope(
  question: string,
  sourceScope: QuerySourceScope,
  hasRealGitHub: boolean,
): QuerySourceScope {
  if (sourceScope !== "all" || !hasRealGitHub) {
    return sourceScope;
  }

  return isRepoQuestion(question) ? "current_repo" : sourceScope;
}

function isRepoQuestion(question: string) {
  const normalized = question.toLowerCase();
  return /\b(repo|repository|github|issue|issues|pr|prs|pull request|pull requests|code|stale|owner)\b/.test(
    normalized,
  );
}

function firstRepository(connection?: SourceConnectionView) {
  const repositories = connection?.metadata.repositories;
  if (Array.isArray(repositories)) {
    return repositories.find((item): item is string => typeof item === "string") ?? "";
  }

  return "";
}

function RelatedList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="stack">
      <h3>{title}</h3>
      <div className="citation-list">{children}</div>
    </div>
  );
}
