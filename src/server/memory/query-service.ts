import type { AuthenticatedUser, MemoryQueryResult, QuerySourceScope } from "@/types/company-brain";
import { getAiProvider } from "@/server/ai/mock-provider";
import { answerActionQuestion } from "@/server/actions/service";
import { requireScope } from "@/server/auth/session";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { answerGraphQuestion } from "@/server/graph/query-service";
import { answerIntelligenceQuestion } from "@/server/intelligence/service";
import { listArtifactsForUser, recordQueryResult } from "@/server/memory/store";
import { answerOperatingQuestion } from "@/server/operating/service";
import { getFeatureFlags } from "@/server/runtime/feature-flags";
import { getGitHubSourceState } from "@/server/sources/github-connection-state";
import { evidenceConfidence, retrieveRelevantEvidence, shouldPreferRealGitHub } from "./retrieval";

export async function answerCompanyMemoryQuestion(params: {
  user: AuthenticatedUser;
  question: string;
  sourceScope?: QuerySourceScope;
}): Promise<MemoryQueryResult> {
  requireScope(params.user, "memory:read");
  const flags = getFeatureFlags();
  const requestedSourceScope =
    flags.hideDemoDataFromAsk && (!params.sourceScope || params.sourceScope === "all")
      ? "all_real"
      : (params.sourceScope ?? "all");
  const artifacts = await listArtifactsForUser(params.user);
  const githubState = await getGitHubSourceState(params.user, undefined, artifacts);
  const forceMemoryRetrieval =
    requestedSourceScope === "current_repo" ||
    requestedSourceScope === "real_github" ||
    requestedSourceScope === "real_slack" ||
    requestedSourceScope === "github_slack" ||
    requestedSourceScope === "all_real" ||
    requestedSourceScope === "demo" ||
    shouldPreferRealGitHub(params.question, artifacts);

  const operatingAnswer = forceMemoryRetrieval
    ? undefined
    : await answerOperatingQuestion(params.user, params.question);

  if (operatingAnswer) {
    await recordQueryResult(params.user, operatingAnswer);
    return operatingAnswer;
  }

  const actionAnswer = forceMemoryRetrieval
    ? undefined
    : await answerActionQuestion(params.user, params.question);

  if (actionAnswer) {
    await recordQueryResult(params.user, actionAnswer);
    return actionAnswer;
  }

  const intelligenceAnswer = forceMemoryRetrieval
    ? undefined
    : await answerIntelligenceQuestion(params.user, params.question);

  if (intelligenceAnswer) {
    await recordQueryResult(params.user, intelligenceAnswer);
    return intelligenceAnswer;
  }

  const graphAnswer = forceMemoryRetrieval
    ? undefined
    : await answerGraphQuestion(params.user, params.question);

  if (graphAnswer) {
    await recordQueryResult(params.user, graphAnswer);
    return graphAnswer;
  }

  await recordAuditEvent(params.user, {
    action: "QUERY_CREATED",
    subjectType: "Query",
    metadata: {
      question: params.question,
      sourceScope: requestedSourceScope,
      forcedRealGitHub: forceMemoryRetrieval,
    },
  });

  const evidence = await retrieveRelevantEvidence({
    user: params.user,
    question: params.question,
    limit: 6,
    sourceScope: requestedSourceScope,
    activeRepo: githubState.activeRepo,
  });
  const confidence = evidenceConfidence(evidence[0]?.score ?? 0, evidence.length);
  const provider = getAiProvider();
  const resolvedSourceScopeLabel = sourceScopeLabel(requestedSourceScope, forceMemoryRetrieval);
  const answer = await provider.answerQuestion({
    question: params.question,
    evidence,
    confidence,
    sourceScopeLabel: resolvedSourceScopeLabel,
  });
  const preciseMissingEvidence = missingRealGitHubEvidenceMessage(
    params.question,
    artifacts,
    evidence.length,
    requestedSourceScope,
  );
  const finalAnswer = preciseMissingEvidence
    ? {
        ...answer,
        answer: preciseMissingEvidence,
        confidence: "insufficient" as const,
        evidenceLabel: "Repo content evidence missing",
      }
    : answer;

  await recordAuditEvent(params.user, {
    action: "QUERY_ANSWERED",
    subjectType: "QueryResult",
    metadata: {
      provider: finalAnswer.provider,
      model: finalAnswer.model,
      citationCount: finalAnswer.citations.length,
      confidence: finalAnswer.confidence,
      evidenceCount: evidence.length,
    },
  });

  const result = {
    ...finalAnswer,
    question: params.question,
    retrievedEvidence: evidence,
    sourceScope: requestedSourceScope,
    sourceScopeLabel: resolvedSourceScopeLabel,
    createdAt: new Date().toISOString(),
  };

  await recordQueryResult(params.user, result);

  return result;
}

function sourceScopeLabel(sourceScope: QuerySourceScope, forcedRealGitHub: boolean): string {
  if (forcedRealGitHub && sourceScope === "all") {
    return "Real GitHub";
  }

  const labels: Record<QuerySourceScope, string> = {
    all: "All sources",
    all_real: "All real sources",
    github_slack: "GitHub + Slack",
    current_repo: "Current repo",
    real_github: "Real GitHub",
    real_slack: "Real Slack",
    demo: "Demo data",
  };

  return labels[sourceScope];
}

function missingRealGitHubEvidenceMessage(
  question: string,
  artifacts: Awaited<ReturnType<typeof listArtifactsForUser>>,
  evidenceCount: number,
  sourceScope: QuerySourceScope,
): string | undefined {
  if (
    evidenceCount > 0 ||
    !["current_repo", "real_github", "real_slack", "github_slack", "all_real", "all"].includes(
      sourceScope,
    )
  ) {
    return undefined;
  }

  const normalizedQuestion = question.toLowerCase();
  const asksForStaleWork =
    /\b(stale|blocked|no owner|old issue|inactive pr|needs attention)\b/.test(normalizedQuestion);
  const asksForRecentChanges =
    /\b(changed recently|recent changes|recent prs|recent issues|changelog|latest work|what changed)\b/.test(
      normalizedQuestion,
    );
  const asksForEngineeringFocus =
    /\b(engineering focus|should engineering focus|priorities|next work|technical debt|risks)\b/.test(
      normalizedQuestion,
    );
  const asksForRepoOverview =
    /\b(repo|repository|app|project|routes|route|source|files|contain|contains)\b/.test(
      normalizedQuestion,
    );
  const asksForSlack =
    /\b(slack|blocker|blockers|decision|decisions|discuss|discussing|team update|promise|promises|channel|thread|message|messages|pricing)\b/.test(
      normalizedQuestion,
    );

  const realGithubArtifacts = artifacts.filter(
    (artifact) =>
      artifact.sourceType === "GITHUB" &&
      (artifact.metadata.dataMode === "real" || artifact.metadata.integrationMode === "real"),
  );
  const realSlackArtifacts = artifacts.filter(
    (artifact) =>
      artifact.sourceType === "SLACK" &&
      (artifact.metadata.dataMode === "real" || artifact.metadata.integrationMode === "real"),
  );

  if ((sourceScope === "real_slack" || asksForSlack) && realSlackArtifacts.length === 0) {
    return "Slack is not connected yet. Connect Slack to answer communication questions.";
  }

  if (realGithubArtifacts.length > 0 && asksForStaleWork) {
    return "I do not have enough GitHub issue or pull request evidence to identify stale work. Sync issues and pull requests with updated dates enabled.";
  }

  if (realGithubArtifacts.length > 0 && asksForRecentChanges) {
    return "I do not have enough recent GitHub issue or pull request evidence to explain what changed recently. Sync issues and pull requests with updated dates enabled.";
  }

  if (realGithubArtifacts.length > 0 && asksForEngineeringFocus) {
    return "I do not have enough GitHub issue, pull request, or source-summary evidence to recommend engineering priorities. Sync issues, pull requests, and source summaries.";
  }

  if (!asksForRepoOverview) {
    return undefined;
  }

  const hasRepoContent = realGithubArtifacts.some((artifact) =>
    [
      "repository_readme",
      "repository_generated_overview",
      "repository_file_tree",
      "repository_package",
      "repository_route",
      "repository_source_summary",
    ].includes(String(artifact.metadata.artifactKind ?? "")),
  );

  if (realGithubArtifacts.length > 0 && !hasRepoContent) {
    return "GitHub is connected, but repo structure evidence is missing. Resync with file tree, package.json, and source summaries enabled.";
  }

  return undefined;
}
