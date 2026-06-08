import type { AiAnswer } from "@/types/company-brain";
import {
  buildCitation,
  labelForConfidence,
  type AiProvider,
  type AiQuestionContext,
} from "./provider";

type OpenAIChatResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

export class OpenAiProvider implements AiProvider {
  name = "openai";
  model = process.env.AI_MODEL || "gpt-4o-mini";

  async answerQuestion(context: AiQuestionContext): Promise<AiAnswer> {
    const evidence = context.evidence.slice(0, 8);

    if (evidence.length === 0) {
      return {
        answer:
          "I do not have enough source evidence in company memory to answer this yet. Sync repo evidence first.",
        citations: [],
        provider: this.name,
        model: this.model,
        confidence: "insufficient",
        evidenceLabel: "No retrieved source evidence",
      };
    }

    const citations = evidence.map((item) => buildCitation(item, context.confidence));
    const answer = await this.synthesizeAnswer(context, evidenceForPrompt(evidence));

    return {
      answer,
      citations,
      provider: this.name,
      model: this.model,
      confidence: context.confidence,
      evidenceLabel: labelForConfidence(context.confidence),
    };
  }

  private async synthesizeAnswer(
    context: AiQuestionContext,
    evidenceText: string,
  ): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return fallbackAnswer(context, evidenceText);
    }

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.1,
          messages: [
            {
              role: "system",
              content:
                "You answer only from the provided SignalNerve evidence. Do not invent facts, tools, files, citations, customers, dates, or outcomes. If evidence is weak, say what is supported and what is uncertain. Do not include citation URLs; citations are attached separately by the server.",
            },
            {
              role: "user",
              content: [
                `Question: ${context.question}`,
                `Evidence confidence: ${context.confidence}`,
                "Retrieved evidence:",
                evidenceText,
                "",
                "Write a concise answer grounded only in the retrieved evidence.",
              ].join("\n"),
            },
          ],
        }),
      });

      if (!response.ok) {
        return fallbackAnswer(context, evidenceText);
      }

      const data = (await response.json()) as OpenAIChatResponse;
      const content = data.choices?.[0]?.message?.content?.trim();
      return content || fallbackAnswer(context, evidenceText);
    } catch {
      return fallbackAnswer(context, evidenceText);
    }
  }
}

function evidenceForPrompt(evidence: AiQuestionContext["evidence"]): string {
  return evidence
    .map((item, index) =>
      [
        `[${index + 1}] ${item.artifact.sourceType}: ${item.artifact.title}`,
        `URL: ${item.artifact.url}`,
        `Artifact kind: ${String(item.artifact.metadata.artifactKind ?? item.artifact.kind)}`,
        `Quote: ${item.chunk.content.slice(0, 1_200)}`,
      ].join("\n"),
    )
    .join("\n\n");
}

function fallbackAnswer(context: AiQuestionContext, evidenceText: string): string {
  if (context.confidence === "insufficient") {
    return `The available evidence is too weak to answer confidently. Closest retrieved evidence:\n${evidenceText}`;
  }

  return `Based on the retrieved SignalNerve evidence:\n${evidenceText}`;
}
