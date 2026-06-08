import type { AiAnswer } from "@/types/company-brain";
import {
  assertAnswerHasCitations,
  buildCitation,
  labelForConfidence,
  selectCitationEvidence,
  synthesizeGroundedFallback,
  type AiProvider,
  type AiQuestionContext,
} from "./provider";
import { OpenAiProvider } from "./openai-provider";

export class MockAiProvider implements AiProvider {
  name = "mock";
  model = "mock-cited-answer-v1";

  async answerQuestion(context: AiQuestionContext): Promise<AiAnswer> {
    const topEvidence = selectCitationEvidence(context.evidence, 5);

    if (topEvidence.length === 0) {
      return {
        answer:
          "I do not have enough source evidence in company memory to answer this yet. Connect or sync a source first.",
        citations: [],
        provider: this.name,
        model: this.model,
        confidence: "insufficient",
        evidenceLabel: "No retrieved source evidence",
      };
    }

    const citations = topEvidence.map((evidence) => buildCitation(evidence, context.confidence));

    return assertAnswerHasCitations({
      answer: synthesizeGroundedFallback({ ...context, evidence: topEvidence }),
      citations,
      provider: this.name,
      model: this.model,
      confidence: context.confidence,
      evidenceLabel: labelForConfidence(context.confidence),
    });
  }
}

export function getAiProvider(): AiProvider {
  if (process.env.AI_PROVIDER === "openai" && process.env.OPENAI_API_KEY) {
    console.info("[signalnerve.ai] provider selected", {
      provider: "openai",
      model: process.env.AI_MODEL || "gpt-4o-mini",
      ready: true,
    });
    return new OpenAiProvider();
  }

  console.info("[signalnerve.ai] provider selected", {
    provider: "mock",
    model: "mock-cited-answer-v1",
    ready: true,
    openAIRequested: process.env.AI_PROVIDER === "openai",
  });
  return new MockAiProvider();
}
