/* global console, process */

import fs from "node:fs";

const artifactPath = process.env.EVAL_GITHUB_FIXTURE ?? "eval/github-fixture.json";
const questionPath = process.env.EVAL_GITHUB_QUESTIONS ?? "eval/github-questions.json";
const artifacts = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
const questions = JSON.parse(fs.readFileSync(questionPath, "utf8"));
const results = questions.map((item) => evaluateQuestion(item, artifacts));
const summary = {
  ok: results.every((result) => result.pass),
  averageRecallAtK:
    results.reduce((sum, result) => sum + result.recallAtK, 0) / Math.max(1, results.length),
  results,
};

console.log(JSON.stringify(summary, null, 2));

if (!summary.ok) {
  process.exitCode = 1;
}

function evaluateQuestion(item, sourceArtifacts) {
  const ranked = rankArtifacts(item.question, sourceArtifacts).slice(0, 5);
  const citedIds = ranked.length > 0 ? ranked.map((artifact) => artifact.id) : [];
  const expectedIds = item.expectedArtifactIds ?? [];
  const hits = expectedIds.filter((id) => citedIds.includes(id)).length;
  const recallAtK = expectedIds.length === 0 ? 1 : hits / expectedIds.length;
  const citationPresence = citedIds.length > 0;
  const insufficientEvidence = ranked.length === 0 || maxScore(item.question, ranked) < 0.3;

  return {
    question: item.question,
    recallAtK,
    citationPresence,
    insufficientEvidence,
    citedIds,
    pass:
      recallAtK >= 0.5 &&
      (!item.requiresCitation || citationPresence) &&
      (!item.requiresInsufficientEvidence || insufficientEvidence),
  };
}

function rankArtifacts(question, sourceArtifacts) {
  return sourceArtifacts
    .map((artifact) => ({ artifact, score: scoreArtifact(question, artifact) }))
    .filter((item) => item.score >= 0.3)
    .sort((left, right) => right.score - left.score)
    .map((item) => item.artifact);
}

function maxScore(question, artifacts) {
  return Math.max(0, ...artifacts.map((artifact) => scoreArtifact(question, artifact)));
}

function scoreArtifact(question, artifact) {
  const questionTerms = tokenize(question);
  const questionSet = new Set(questionTerms);
  const textTerms = tokenize(
    `${artifact.title} ${artifact.body} ${(artifact.labels ?? []).join(" ")} ${artifact.kind}`,
  );
  const textSet = new Set(textTerms);
  const overlap = questionTerms.filter((term) => textSet.has(term)).length;
  const phraseBoosts = [
    questionSet.has("bug") || questionSet.has("bugs")
      ? (artifact.labels ?? []).includes("bug")
        ? 2
        : 0
      : 0,
    questionSet.has("owner") && artifact.body.toLowerCase().includes("assignee: none") ? 2 : 0,
    questionSet.has("prs") || questionSet.has("pull")
      ? artifact.kind === "PULL_REQUEST"
        ? 2
        : 0
      : 0,
    questionSet.has("resolved") && /fixes\s+#\d+/i.test(artifact.body) ? 2 : 0,
  ];

  return (
    overlap / Math.max(1, questionTerms.length) +
    phraseBoosts.reduce((sum, value) => sum + value, 0)
  );
}

function tokenize(value) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9#]+/)
    .filter((term) => term.length > 2)
    .filter((term) => !["what", "which", "have", "with", "from", "this", "that"].includes(term));
}
