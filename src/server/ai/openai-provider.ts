import type { AiAnswer } from "@/types/company-brain";
import {
  buildCitation,
  labelForConfidence,
  selectCitationEvidence,
  synthesizeGroundedFallback,
  type AiProvider,
  type AiQuestionContext,
} from "./provider";
import {
  createOpenAiResponsesClient,
  OpenAIResponsesError,
  readOutputText,
} from "./openai-responses-client";

export class OpenAiProvider implements AiProvider {
  name = "openai";
  model = process.env.AI_MODEL || "gpt-4o-mini";

  async answerQuestion(context: AiQuestionContext): Promise<AiAnswer> {
    const evidence = selectCitationEvidence(context.evidence, 5);
    console.info("[signalnerve.ai] answer synthesis requested", {
      provider: this.name,
      model: this.model,
      evidenceCount: evidence.length,
      sourceScope: context.sourceScopeLabel ?? "selected sources",
      artifactTitles: evidence.map((item) => item.artifact.title).slice(0, 5),
    });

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
    const synthesis = await this.synthesizeAnswer(
      { ...context, evidence },
      evidenceForPrompt(evidence),
    );

    return {
      answer: synthesis.answer,
      citations,
      provider: this.name,
      model: this.model,
      confidence: synthesis.failed ? "low" : context.confidence,
      evidenceLabel: synthesis.failed
        ? "AI synthesis failed, but source evidence was retrieved."
        : labelForConfidence(context.confidence),
    };
  }

  private async synthesizeAnswer(
    context: AiQuestionContext,
    evidenceText: string,
  ): Promise<{ answer: string; failed: boolean }> {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return { answer: synthesizeGroundedFallback(context), failed: false };
    }

    try {
      const client = createOpenAiResponsesClient(apiKey);
      const response = await client.responses.create({
        model: this.model,
        instructions:
          "You are SignalNerve. Answer the user using only the provided evidence. Do not invent facts. Do not paste raw citation lists. Do not include full URLs. Do not repeat evidence blocks. Write a concise, useful answer. Citations are handled separately by the UI.",
        input: [
          `Question: ${context.question}`,
          `Selected source scope: ${context.sourceScopeLabel ?? "selected sources"}`,
          `Evidence confidence: ${context.confidence}`,
          "Retrieved evidence:",
          evidenceText,
          "",
          "Return answer text only. Use concise bullets when useful. Do not include a separate evidence or citation section.",
        ].join("\n"),
        max_output_tokens: 700,
      });

      const content = readOutputText(response);
      const cleanContent = content ? stripRawEvidenceDump(content) : undefined;
      if (cleanContent) {
        console.info("[signalnerve.ai] OpenAI synthesis succeeded", {
          provider: this.name,
          model: this.model,
          evidenceCount: context.evidence.length,
        });
        return { answer: cleanContent, failed: false };
      }

      console.warn("[signalnerve.ai] OpenAI synthesis returned empty or raw evidence output", {
        provider: this.name,
        model: this.model,
        evidenceCount: context.evidence.length,
      });
      return { answer: synthesizeGroundedFallback(context), failed: false };
    } catch (error) {
      console.warn("[signalnerve.ai] OpenAI synthesis failed", {
        provider: this.name,
        model: this.model,
        evidenceCount: context.evidence.length,
        status: error instanceof OpenAIResponsesError ? error.status : undefined,
        error: error instanceof Error ? error.message : "unknown error",
      });
      return {
        answer: "AI synthesis failed, but source evidence was retrieved.",
        failed: true,
      };
    }
  }
}

function evidenceForPrompt(evidence: AiQuestionContext["evidence"]): string {
  return evidence
    .map((item, index) =>
      [
        `Citation ${index + 1}`,
        `Title: ${item.artifact.title}`,
        `Source: ${item.artifact.sourceType}`,
        `URL: ${item.artifact.url}`,
        `Artifact kind: ${String(item.artifact.metadata.artifactKind ?? item.artifact.kind)}`,
        `Repository: ${String(item.artifact.metadata.repository ?? "")}`,
        `Path: ${String(item.artifact.metadata.path ?? item.artifact.metadata.filePath ?? "")}`,
        `Quote: ${item.chunk.content.slice(0, 1_200)}`,
      ].join("\n"),
    )
    .join("\n\n");
}

function stripRawEvidenceDump(answer: string): string {
  if (containsRawEvidenceDump(answer)) {
    return "";
  }

  return answer
    .split("\n")
    .filter((line) => !/^\[\d+\]\s+\w+:/i.test(line.trim()))
    .join("\n")
    .trim();
}

function containsRawEvidenceDump(answer: string): boolean {
  return (
    /\[\d+\]\s+(GITHUB|SLACK|LINEAR|JIRA|NOTION|MEETING|UPLOAD):/i.test(answer) ||
    /Based on the retrieved SignalNerve evidence/i.test(answer) ||
    /Retrieved evidence:/i.test(answer)
  );
}
