import type { AuthenticatedUser, MemoryQueryResult, QuerySourceScope } from "@/types/company-brain";
import { getAiProvider } from "@/server/ai/mock-provider";
import { answerActionQuestion } from "@/server/actions/service";
import { requireScope } from "@/server/auth/session";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { answerGraphQuestion } from "@/server/graph/query-service";
import { answerIntelligenceQuestion } from "@/server/intelligence/service";
import { listArtifactsForUser, recordQueryResult } from "@/server/memory/store";
import { answerOperatingQuestion } from "@/server/operating/service";
import { evidenceConfidence, retrieveRelevantEvidence, shouldPreferRealGitHub } from "./retrieval";

export async function answerCompanyMemoryQuestion(params: {
  user: AuthenticatedUser;
  question: string;
  sourceScope?: QuerySourceScope;
}): Promise<MemoryQueryResult> {
  requireScope(params.user, "memory:read");
  const requestedSourceScope =
    process.env.HIDE_DEMO_DATA_FROM_ASK === "true" &&
    (!params.sourceScope || params.sourceScope === "all")
      ? "real_github"
      : (params.sourceScope ?? "all");
  const artifacts = await listArtifactsForUser(params.user);
  const forceMemoryRetrieval =
    requestedSourceScope === "current_repo" ||
    requestedSourceScope === "real_github" ||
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
  });
  const confidence = evidenceConfidence(evidence[0]?.score ?? 0, evidence.length);
  const provider = getAiProvider();
  const answer = await provider.answerQuestion({
    question: params.question,
    evidence,
    confidence,
  });

  await recordAuditEvent(params.user, {
    action: "QUERY_ANSWERED",
    subjectType: "QueryResult",
    metadata: {
      provider: answer.provider,
      model: answer.model,
      citationCount: answer.citations.length,
      confidence: answer.confidence,
      evidenceCount: evidence.length,
    },
  });

  const result = {
    ...answer,
    question: params.question,
    retrievedEvidence: evidence,
    sourceScope: requestedSourceScope,
    sourceScopeLabel: sourceScopeLabel(requestedSourceScope, forceMemoryRetrieval),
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
    current_repo: "Current repo",
    real_github: "Real GitHub",
    demo: "Demo data",
  };

  return labels[sourceScope];
}
