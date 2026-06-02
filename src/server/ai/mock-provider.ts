import type { AiAnswer } from "@/types/company-brain";
import {
  assertAnswerHasCitations,
  buildCitation,
  type AiProvider,
  type AiQuestionContext,
} from "./provider";

export class MockAiProvider implements AiProvider {
  name = "mock";
  model = "mock-cited-answer-v1";

  async answerQuestion(context: AiQuestionContext): Promise<AiAnswer> {
    const topEvidence = context.evidence.slice(0, 4);

    if (topEvidence.length === 0) {
      return {
        answer:
          "I do not have enough source evidence in company memory to answer this yet. Sync demo sources or connect a real source first.",
        citations: [],
        provider: this.name,
        model: this.model,
        confidence: "insufficient",
        evidenceLabel: "No retrieved source evidence",
      };
    }

    const citations = topEvidence.map((evidence) => buildCitation(evidence, context.confidence));
    const evidenceSummary = topEvidence
      .map((evidence) => {
        const sentence = selectBestSentence(context.question, evidence.chunk.content);
        return `- ${sentence} [${evidence.artifact.sourceType}: ${evidence.artifact.title}]`;
      })
      .join("\n");

    const answer =
      context.confidence === "insufficient"
        ? `The available sources are weak for this question, so I would not treat this as established fact. The closest evidence says:\n${evidenceSummary}`
        : `Based on the retrieved company memory:\n${evidenceSummary}`;

    return assertAnswerHasCitations({
      answer,
      citations,
      provider: this.name,
      model: this.model,
      confidence: context.confidence,
      evidenceLabel: labelForConfidence(context.confidence),
    });
  }
}

export function getAiProvider(): AiProvider {
  return new MockAiProvider();
}

function selectBestSentence(question: string, content: string): string {
  const questionTerms = question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((term) => term.length > 3);
  const sentences = content.split(/(?<=[.!?])\s+/).filter(Boolean);

  return (
    sentences
      .map((sentence) => ({
        sentence,
        score: questionTerms.filter((term) => sentence.toLowerCase().includes(term)).length,
      }))
      .sort((left, right) => right.score - left.score)[0]?.sentence ?? content.slice(0, 240)
  );
}

function labelForConfidence(confidence: AiAnswer["confidence"]): string {
  const labels: Record<AiAnswer["confidence"], string> = {
    high: "Strong evidence from multiple relevant sources",
    medium: "Moderate evidence from retrieved sources",
    low: "Limited evidence; verify before acting",
    insufficient: "Insufficient evidence; answer is a refusal or nearest-source summary",
  };

  return labels[confidence];
}
