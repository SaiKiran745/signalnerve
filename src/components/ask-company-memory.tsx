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

const slackQuestions = [
  "What blockers came up this week?",
  "What did we decide about pricing?",
  "What is the team discussing most?",
  "What promises were made?",
  "Which GitHub work is related to Slack discussions?",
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
  const [hasRealSlack, setHasRealSlack] = useState(false);
  const [connectedSlackWorkspace, setConnectedSlackWorkspace] = useState("");
  const [result, setResult] = useState<MemoryQueryResult | null>(null);
  const [history, setHistory] = useState<string[]>([]);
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
    const nextSourceScope = effectiveSourceScope(
      nextQuestion,
      sourceScope,
      hasRealGitHub,
      hasRealSlack,
    );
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
      setHistory((items) =>
        [nextQuestion, ...items.filter((item) => item !== nextQuestion)].slice(0, 6),
      );
      setBanner({
        tone: "success",
        title: `Answer ready · ${citationCountLabel(data.citations.length)}`,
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
        github?: {
          connected: boolean;
          activeRepo?: string;
          artifactCount: number;
        };
        slack?: {
          connected: boolean;
          workspaceName?: string;
          artifactCount: number;
          askReady: boolean;
        };
      };
      const githubConnection = data.connections?.find(
        (connection) => connection.sourceType === "GITHUB",
      );
      const repository = data.github?.activeRepo ?? firstRepository(githubConnection);
      const isReal =
        data.github?.connected ||
        githubConnection?.integrationMode === "real" ||
        githubConnection?.integrationMode === "real-ready";
      setConnectedRepo(repository);
      setHasRealGitHub(
        Boolean(isReal && (data.github?.artifactCount || githubConnection?.artifactCount)),
      );
      setHasRealSlack(Boolean(data.slack?.connected && data.slack.askReady));
      setConnectedSlackWorkspace(data.slack?.workspaceName ?? "");
      if (isReal && (data.github?.artifactCount || githubConnection?.artifactCount)) {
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
      <aside className="panel ask-history">
        <span className="eyebrow">Conversation</span>
        <h2>Ask with evidence</h2>
        <div className="mini-list">
          {(history.length ? history : exampleQuestions.slice(0, 4)).map((example) => (
            <button className="text-button" key={example} onClick={() => void seedAndAsk(example)}>
              {example}
            </button>
          ))}
        </div>
      </aside>

      <div className="ask-chat">
        <div className="panel ask-composer">
          <div className="row-between">
            <div>
              <span className="eyebrow">Command</span>
              <h2>Ask SignalNerve</h2>
              <p>Ask about your company, repo, risks, work, and decisions.</p>
            </div>
            <label className="source-selector">
              <span>Source</span>
              <select
                value={sourceScope}
                onChange={(event) => setSourceScope(event.target.value as QuerySourceScope)}
              >
                <option value="all_real">All real sources</option>
                <option value="github_slack">GitHub + Slack</option>
                <option value="current_repo">Current repo</option>
                <option value="real_github">Real GitHub</option>
                <option value="real_slack">Real Slack</option>
                {!hideDemoData ? <option value="all">All sources</option> : null}
                {demoEnabled && !hideDemoData ? <option value="demo">Demo data</option> : null}
              </select>
            </label>
          </div>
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
          <div className="suggestion-strip">
            {[
              ...(hasRealGitHub ? repoQuestions : []),
              ...(hasRealSlack ? slackQuestions : []),
              ...exampleQuestions,
            ]
              .slice(0, 5)
              .map((example) => (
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
          <details className="disclosure">
            <summary>More prompts</summary>
            <div className="suggestion-strip">
              {[
                ...(hasRealGitHub ? repoQuestions : []),
                ...(hasRealSlack ? slackQuestions : []),
                ...exampleQuestions,
              ]
                .slice(5)
                .map((example) => (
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
          </details>
        </div>

        <div className="panel answer-panel">
          <div className="answer-header">
            <div className="button-row">
              {result?.sourceScopeLabel ? <EvidenceChip label={result.sourceScopeLabel} /> : null}
              {connectedRepo ? <EvidenceChip label={connectedRepo} /> : null}
              {connectedSlackWorkspace ? <EvidenceChip label={connectedSlackWorkspace} /> : null}
            </div>
            <div className="button-row">
              {result ? <EvidenceChip label={friendlyEvidence(result.confidence)} /> : null}
              {result ? <EvidenceChip label={citationCountLabel(result.citations.length)} /> : null}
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
              <div className="message-row user-message">
                <p>{result.question}</p>
              </div>
              <div className="message-row assistant-message">
                <p className="answer-text">{result.answer}</p>
              </div>
              {result.confidence === "insufficient" ? (
                <a className="secondary-button compact-button evidence-cta" href="/sources">
                  {isIssueOrStaleQuestion(result.question)
                    ? "Sync issues and pull requests"
                    : "Sync repo overview"}
                </a>
              ) : null}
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
              <RelatedList title="Citations">
                {result.citations.length ? (
                  result.citations.map((citation, index) => (
                    <a
                      className="citation evidence-card"
                      href={citation.url}
                      key={`${citation.artifactId}-${citation.chunkId ?? "artifact"}-${index}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <EvidenceChip label={citation.sourceType} />
                      <strong>{citation.title}</strong>
                      <span>{citation.quote}</span>
                    </a>
                  ))
                ) : (
                  <EmptyState
                    title="No citations yet"
                    body="Sync repo overview evidence, then ask again."
                    action={
                      <a className="secondary-button compact-button" href="/sources">
                        Sync repo overview
                      </a>
                    }
                  />
                )}
              </RelatedList>
            </>
          ) : (
            <EmptyState
              title="Ask your first operating question"
              body="Ask SignalNerve what changed, what is blocked, or what needs attention."
            />
          )}
        </div>
      </div>
    </section>
  );
}

function isIssueOrStaleQuestion(question: string) {
  return /\b(stale|issue|issues|pr|pull request|blocked|no owner|inactive)\b/i.test(question);
}

function citationCountLabel(count: number) {
  if (count === 0) return "No citations yet";
  if (count === 1) return "1 citation";
  return `${count} citations`;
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
  hasRealSlack: boolean,
): QuerySourceScope {
  if (!["all", "all_real"].includes(sourceScope)) {
    return sourceScope;
  }

  if (hasRealGitHub && hasRealSlack && isCrossSourceQuestion(question)) {
    return "github_slack";
  }

  if (hasRealGitHub && isRepoQuestion(question)) {
    return "current_repo";
  }

  if (hasRealSlack && isSlackQuestion(question)) {
    return "real_slack";
  }

  return sourceScope === "all" ? "all_real" : sourceScope;
}

function isCrossSourceQuestion(question: string) {
  const normalized = question.toLowerCase();
  return (
    isRepoQuestion(question) &&
    isSlackQuestion(question) &&
    /\b(relate|related|connect|connected|link|linked|discuss|discussions|mentioned|about)\b/.test(
      normalized,
    )
  );
}

function isRepoQuestion(question: string) {
  const normalized = question.toLowerCase();
  return /\b(repo|repository|github|issue|issues|pr|prs|pull request|pull requests|code|stale|owner)\b/.test(
    normalized,
  );
}

function isSlackQuestion(question: string) {
  return /\b(slack|blocker|blockers|decision|decisions|discuss|discussing|team update|promise|promises|channel|thread|message|messages|pricing)\b/i.test(
    question,
  );
}

function firstRepository(connection?: SourceConnectionView) {
  if (typeof connection?.metadata.activeRepo === "string") {
    return connection.metadata.activeRepo;
  }

  if (typeof connection?.metadata.repository === "string") {
    return connection.metadata.repository;
  }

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
