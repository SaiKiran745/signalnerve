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
  sourceScopeLabel?: string;
};

export interface AiProvider {
  name: string;
  model: string;
  answerQuestion(context: AiQuestionContext): Promise<AiAnswer>;
}

export function labelForConfidence(confidence: AiAnswer["confidence"]): string {
  const labels: Record<AiAnswer["confidence"], string> = {
    high: "Strong evidence from multiple relevant sources",
    medium: "Moderate evidence from retrieved sources",
    low: "Limited evidence; verify before acting",
    insufficient: "Insufficient evidence; answer is a refusal or nearest-source summary",
  };

  return labels[confidence];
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

export function selectCitationEvidence(evidence: QueryEvidence[], limit = 5): QueryEvidence[] {
  const seenArtifacts = new Set<string>();
  const seenKinds = new Set<string>();
  const diverse: QueryEvidence[] = [];
  const fallback: QueryEvidence[] = [];

  for (const item of evidence) {
    if (seenArtifacts.has(item.artifact.id)) {
      continue;
    }

    seenArtifacts.add(item.artifact.id);
    const kind = String(item.artifact.metadata.artifactKind ?? item.artifact.kind);

    if (!seenKinds.has(kind)) {
      diverse.push(item);
      seenKinds.add(kind);
    } else {
      fallback.push(item);
    }
  }

  return [...diverse, ...fallback].slice(0, limit);
}

export function synthesizeGroundedFallback(context: AiQuestionContext): string {
  const evidence = selectCitationEvidence(context.evidence, 5);

  if (evidence.length === 0) {
    return "I do not have enough source evidence to answer this yet.";
  }

  const normalized = context.question.toLowerCase();
  const bullets = evidence.slice(0, 5).map((item) => {
    const kind = friendlyKind(item);
    const sentence = bestReadableSentence(context.question, item.chunk.content);
    return `- ${kind}: ${sentence}`;
  });
  const uncertainty =
    context.confidence === "low" || context.confidence === "insufficient"
      ? "\n\nEvidence is limited, so treat this as a starting point rather than a final conclusion."
      : "";

  if (/\b(stale|blocked|no owner|old issue|inactive pr|needs attention)\b/.test(normalized)) {
    return (
      [
        "The strongest evidence points to these items needing engineering attention:",
        ...bullets,
      ].join("\n") + uncertainty
    );
  }

  if (
    /\b(engineering focus|should engineering focus|priorities|next work|technical debt|risks)\b/.test(
      normalized,
    )
  ) {
    return (
      ["Engineering should focus on the evidence-backed areas below:", ...bullets].join("\n") +
      uncertainty
    );
  }

  if (
    /\b(changed recently|recent changes|recent prs|recent issues|latest work|changelog)\b/.test(
      normalized,
    )
  ) {
    return ["Recent GitHub evidence shows:", ...bullets].join("\n") + uncertainty;
  }

  if (/\b(repo|repository|what is this app|what does this app|explain this)\b/.test(normalized)) {
    return ["This repository appears to contain:", ...bullets].join("\n") + uncertainty;
  }

  return ["Based on the retrieved evidence:", ...bullets].join("\n") + uncertainty;
}

export function assertAnswerHasCitations(answer: AiAnswer): AiAnswer {
  if (answer.citations.length === 0) {
    throw new Error("AI answers must include at least one source citation.");
  }

  return answer;
}

function friendlyKind(evidence: QueryEvidence): string {
  const kind = String(evidence.artifact.metadata.artifactKind ?? evidence.artifact.kind);
  const labels: Record<string, string> = {
    repository_generated_overview: "repo overview",
    repository_readme: "README",
    repository_package: "package.json",
    repository_file_tree: "file tree",
    repository_route: "routes",
    repository_source_summary: "source summary",
    pull_request: "pull request",
    issue: "issue",
    PULL_REQUEST: "pull request",
    ISSUE: "issue",
  };

  return labels[kind] ?? kind.replaceAll("_", " ");
}

function bestReadableSentence(question: string, content: string): string {
  const cleaned = content
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[`*_>#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const questionTerms = question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((term) => term.length > 3);
  const sentences = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20);
  const best =
    sentences
      .map((sentence) => ({
        sentence,
        score: questionTerms.filter((term) => sentence.toLowerCase().includes(term)).length,
      }))
      .sort((left, right) => right.score - left.score)[0]?.sentence ?? cleaned.slice(0, 220);

  return best.length > 260 ? `${best.slice(0, 257).trim()}...` : best;
}
