import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAnswerHasCitations, buildCitation, selectCitationEvidence } from "./provider";
import { getAiProvider, MockAiProvider } from "./mock-provider";
import { OpenAiProvider } from "./openai-provider";
import type { AiAnswer, QueryEvidence } from "@/types/company-brain";

const evidence: QueryEvidence = {
  score: 0.8,
  artifact: {
    id: "artifact_1",
    organizationId: "org_1",
    sourceConnectionId: "connection_1",
    sourceType: "GITHUB",
    kind: "PULL_REQUEST",
    title: "Traceable ingestion",
    url: "https://github.com/example/repo/pull/1",
    externalId: "1",
    body: "Preserve source URLs and authorship before AI transforms the artifact.",
    author: "Engineering",
    createdAt: "2026-05-25T10:00:00.000Z",
    updatedAt: "2026-05-25T10:00:00.000Z",
    metadata: {},
    permissions: {
      visibility: "organization",
      allowedRoles: ["OWNER"],
      allowedUserIds: [],
    },
    ingestionStatus: "ingested",
    confidence: "high",
  },
  chunk: {
    id: "chunk_1",
    organizationId: "org_1",
    artifactId: "artifact_1",
    sequence: 0,
    content: "Preserve source URLs and authorship before AI transforms the artifact.",
    tokenCount: 10,
    startOffset: 0,
    endOffset: 68,
    metadata: {},
  },
};

describe("AI citation policy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("builds citations from source artifacts", () => {
    expect(buildCitation(evidence, "high")).toEqual({
      artifactId: "artifact_1",
      chunkId: "chunk_1",
      title: "Traceable ingestion",
      sourceType: "GITHUB",
      url: "https://github.com/example/repo/pull/1",
      quote: "Preserve source URLs and authorship before AI transforms the artifact.",
      confidence: "high",
    });
  });

  it("rejects AI answers without citations", () => {
    const answer: AiAnswer = {
      answer: "No sources here",
      citations: [],
      provider: "mock",
      model: "mock",
      confidence: "insufficient",
      evidenceLabel: "No evidence",
    };

    expect(() => assertAnswerHasCitations(answer)).toThrow("AI answers must include");
  });

  it("uses the mock provider when OpenAI is not configured", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");

    expect(getAiProvider()).toBeInstanceOf(MockAiProvider);
  });

  it("uses the OpenAI provider when configured", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("AI_MODEL", "gpt-test");

    const provider = getAiProvider();

    expect(provider).toBeInstanceOf(OpenAiProvider);
    expect(provider.model).toBe("gpt-test");
  });

  it("keeps OpenAI answers grounded and preserves server-built citations", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("AI_MODEL", "gpt-test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        expect(String(url)).toBe("https://api.openai.com/v1/responses");
        expect(JSON.stringify(init?.body)).toContain("Retrieved evidence");
        expect(JSON.stringify(init?.body)).toContain("Citations are handled separately by the UI");
        expect(JSON.stringify(init?.body)).not.toContain("sk-test");
        return new Response(
          JSON.stringify({
            output_text: "The repo preserves source URLs and authorship.",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    const answer = await new OpenAiProvider().answerQuestion({
      question: "What does this repo contain?",
      evidence: [evidence],
      confidence: "high",
    });

    expect(answer.provider).toBe("openai");
    expect(answer.answer).toBe("The repo preserves source URLs and authorship.");
    expect(answer.citations).toHaveLength(1);
    expect(answer.citations[0]?.artifactId).toBe("artifact_1");
  });

  it("does not return raw citation dumps when OpenAI disobeys the prompt", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              output_text:
                "Based on the retrieved SignalNerve evidence:\n[1] GITHUB: README for repo\nURL: https://github.com/example/repo",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );

    const answer = await new OpenAiProvider().answerQuestion({
      question: "What does this repo contain?",
      evidence: [evidence],
      confidence: "high",
    });

    expect(answer.answer).toContain("This repository appears to contain");
    expect(answer.answer).not.toContain("Based on the retrieved SignalNerve evidence");
    expect(answer.answer).not.toContain("[1] GITHUB");
    expect(answer.answer).not.toContain("URL:");
    expect(answer.citations).toHaveLength(1);
  });

  it("OpenAI failure does not return a raw evidence dump", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 })),
    );

    const answer = await new OpenAiProvider().answerQuestion({
      question: "What should engineering focus on?",
      evidence: [evidence],
      confidence: "medium",
    });

    expect(answer.answer).toBe("AI synthesis failed, but source evidence was retrieved.");
    expect(answer.answer).not.toContain("[1] GITHUB");
    expect(answer.answer).not.toContain("URL:");
    expect(answer.citations).toHaveLength(1);
  });

  it("deduplicates repeated citation artifacts", () => {
    const duplicateEvidence = [
      evidence,
      {
        ...evidence,
        chunk: {
          ...evidence.chunk,
          id: "chunk_2",
          content: "Another README chunk from the same artifact.",
        },
      },
    ];

    expect(selectCitationEvidence(duplicateEvidence)).toHaveLength(1);
  });

  it("returns insufficient evidence without calling OpenAI when evidence is missing", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const answer = await new OpenAiProvider().answerQuestion({
      question: "What does this repo contain?",
      evidence: [],
      confidence: "insufficient",
    });

    expect(answer.confidence).toBe("insufficient");
    expect(answer.citations).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not expose OpenAI API keys to client code", () => {
    const root = process.cwd();
    const clientFiles = ["src/app", "src/components"]
      .flatMap((directory) => walk(path.join(root, directory)))
      .filter((file) => /\.(tsx|ts)$/.test(file))
      .filter((file) => !file.includes(`${path.sep}app${path.sep}api${path.sep}`))
      .filter((file) => !file.endsWith(`${path.sep}route.ts`));
    const combined = clientFiles.map((file) => fs.readFileSync(file, "utf8")).join("\n");

    expect(combined).not.toContain("OPENAI_API_KEY");
    expect(combined).not.toContain("NEXT_PUBLIC_OPENAI_API_KEY");
  });
});

function walk(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}
