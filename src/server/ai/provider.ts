import type {
  AiAnswer,
  ArtifactCitation,
  EvidenceConfidence,
  QueryEvidence,
} from "@/types/company-brain";
import { citationFromEvidence } from "@/server/memory/store";

export type AiQuestionContext = {
  question: string;
  evidence: QueryEvidence[];
  confidence: EvidenceConfidence;
};

export interface AiProvider {
  name: string;
  model: string;
  answerQuestion(context: AiQuestionContext): Promise<AiAnswer>;
}

export function buildCitation(
  evidence: QueryEvidence,
  confidence: EvidenceConfidence,
): ArtifactCitation {
  return {
    ...citationFromEvidence({
      artifact: evidence.artifact,
      chunk: evidence.chunk,
      confidence,
    }),
  };
}

export function assertAnswerHasCitations(answer: AiAnswer): AiAnswer {
  if (answer.citations.length === 0) {
    throw new Error("AI answers must include at least one source citation.");
  }

  return answer;
}
