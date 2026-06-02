import type { AuthenticatedUser, MemoryQueryResult } from "@/types/company-brain";
import { getAiProvider } from "@/server/ai/mock-provider";
import { answerActionQuestion } from "@/server/actions/service";
import { requireScope } from "@/server/auth/session";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { answerGraphQuestion } from "@/server/graph/query-service";
import { answerIntelligenceQuestion } from "@/server/intelligence/service";
import { recordQueryResult } from "@/server/memory/store";
import { answerOperatingQuestion } from "@/server/operating/service";
import { evidenceConfidence, retrieveRelevantEvidence } from "./retrieval";

export async function answerCompanyMemoryQuestion(params: {
  user: AuthenticatedUser;
  question: string;
}): Promise<MemoryQueryResult> {
  requireScope(params.user, "memory:read");

  const operatingAnswer = await answerOperatingQuestion(params.user, params.question);

  if (operatingAnswer) {
    await recordQueryResult(params.user, operatingAnswer);
    return operatingAnswer;
  }

  const actionAnswer = await answerActionQuestion(params.user, params.question);

  if (actionAnswer) {
    await recordQueryResult(params.user, actionAnswer);
    return actionAnswer;
  }

  const intelligenceAnswer = await answerIntelligenceQuestion(params.user, params.question);

  if (intelligenceAnswer) {
    await recordQueryResult(params.user, intelligenceAnswer);
    return intelligenceAnswer;
  }

  const graphAnswer = await answerGraphQuestion(params.user, params.question);

  if (graphAnswer) {
    await recordQueryResult(params.user, graphAnswer);
    return graphAnswer;
  }

  await recordAuditEvent(params.user, {
    action: "QUERY_CREATED",
    subjectType: "Query",
    metadata: {
      question: params.question,
    },
  });

  const evidence = await retrieveRelevantEvidence({
    user: params.user,
    question: params.question,
    limit: 6,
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
    createdAt: new Date().toISOString(),
  };

  await recordQueryResult(params.user, result);

  return result;
}
