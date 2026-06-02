/* global console, fetch, process */

import fs from "node:fs";

loadDotEnv();

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const evals = JSON.parse(fs.readFileSync("eval/retrieval-questions.json", "utf8"));

await post(`${appUrl}/api/demo/run`);
const graph = await get(`${appUrl}/api/graph`);
const graphArtifactIds = new Set([
  ...(graph.graph?.nodes ?? []).map((node) => node.sourceArtifactId),
  ...(graph.graph?.edges ?? []).map((edge) => edge.sourceArtifactId),
]);

const results = [];

for (const item of evals) {
  const answer = await post(`${appUrl}/api/memory/query`, { question: item.question });
  const citedIds = new Set((answer.citations ?? []).map((citation) => citation.artifactId));
  const expectedIds = item.expectedArtifactIds ?? [];
  const hits = expectedIds.filter((id) => citedIds.has(id)).length;
  const recallAtK = expectedIds.length === 0 ? 1 : hits / expectedIds.length;
  const citationPresence = (answer.citations ?? []).length > 0;
  const insufficientEvidence = answer.confidence === "insufficient";
  const graphEvidencePresence = Boolean(
    answer.relatedGraphNodes?.length ||
    [...citedIds].some((artifactId) => graphArtifactIds.has(artifactId)) ||
    answer.evidenceLabel?.toLowerCase().includes("graph") ||
    answer.evidenceLabel?.toLowerCase().includes("workflow"),
  );

  results.push({
    question: item.question,
    recallAtK,
    citationPresence,
    graphEvidencePresence,
    insufficientEvidence,
    pass:
      recallAtK >= 0.5 &&
      (!item.requiresCitation || citationPresence) &&
      (!item.requiresGraphEvidence || graphEvidencePresence) &&
      (!item.requiresInsufficientEvidence || insufficientEvidence),
    citedIds: [...citedIds],
  });
}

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

async function post(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

async function get(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

function loadDotEnv() {
  if (!fs.existsSync(".env")) return;

  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const equalsIndex = trimmed.indexOf("=");
    if (equalsIndex === -1) continue;
    process.env[trimmed.slice(0, equalsIndex)] ??= trimmed
      .slice(equalsIndex + 1)
      .replace(/^["']|["']$/g, "");
  }
}
