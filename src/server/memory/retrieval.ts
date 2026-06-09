import type {
  AuthenticatedUser,
  EvidenceConfidence,
  QueryEvidence,
  QuerySourceScope,
  SourceArtifact,
} from "@/types/company-brain";
import { getEmbeddingProvider, cosineSimilarity } from "@/server/ai/embedding-provider";
import { listChunks, listEmbeddings, listArtifactsForUser } from "@/server/memory/store";
import { getGraphSnapshot } from "@/server/graph/extraction-service";

export async function retrieveRelevantEvidence(params: {
  user: AuthenticatedUser;
  question: string;
  limit?: number;
  sourceScope?: QuerySourceScope;
  activeRepo?: string;
}): Promise<QueryEvidence[]> {
  const provider = getEmbeddingProvider();
  const queryEmbedding = await provider.embed(params.question);
  const embeddings = await listEmbeddings(params.user.organizationId);
  const chunks = await listChunks(params.user.organizationId);
  const accessibleArtifacts = await listArtifactsForUser(params.user);
  const accessibleArtifactIds = new Set(accessibleArtifacts.map((artifact) => artifact.id));
  const artifactsById = new Map(accessibleArtifacts.map((artifact) => [artifact.id, artifact]));
  const retrievalPlan = planRetrieval(
    params.question,
    accessibleArtifacts,
    params.sourceScope,
    params.activeRepo,
  );
  const graph = await getGraphSnapshot(params.user).catch(() => ({
    nodes: [],
    edges: [],
    evidence: [],
  }));
  const graphArtifactIds = new Set([
    ...graph.nodes.map((node) => node.sourceArtifactId),
    ...graph.edges.map((edge) => edge.sourceArtifactId),
  ]);

  return embeddings
    .map((embedding) => {
      const chunk = chunks.find((item) => item.id === embedding.chunkId);

      if (!chunk || !accessibleArtifactIds.has(chunk.artifactId)) {
        return undefined;
      }

      const artifact = artifactsById.get(chunk.artifactId);

      if (!artifact) {
        return undefined;
      }

      if (!retrievalPlan.allowedArtifactIds.has(artifact.id)) {
        return undefined;
      }

      const semanticScore = cosineSimilarity(queryEmbedding, embedding.vector);
      const keywordScore = keywordOverlap(params.question, `${artifact.title} ${chunk.content}`);
      const recencyScore = recencyBoost(artifact.updatedAt);
      const sourceScore = sourceTypeBoost(artifact.sourceType, params.question);
      const realGitHubScore = realGitHubBoost(artifact, retrievalPlan);
      const artifactIntentScore = artifactIntentBoost(artifact, params.question);
      const repositoryContentScore = repositoryContentBoost(artifact, params.question);
      const graphScore = graphArtifactIds.has(artifact.id) ? 1 : 0;
      const confidenceScore = confidenceBoost(artifact.confidence);
      const rawScore =
        semanticScore * 0.35 +
        keywordScore * 0.2 +
        recencyScore * 0.07 +
        sourceScore * 0.08 +
        realGitHubScore * 0.12 +
        artifactIntentScore * 0.1 +
        repositoryContentScore * 0.1 +
        graphScore * 0.05 +
        confidenceScore * 0.05;
      const score =
        retrievalPlan.requiresRealGitHub &&
        !retrievalPlan.isGenericRepoQuestion &&
        keywordScore === 0
          ? Math.min(rawScore, 0.1)
          : keywordScore === 0 && sourceScore < 1
            ? Math.min(rawScore, 0.12)
            : rawScore;

      return {
        chunk,
        artifact,
        score,
      };
    })
    .filter((item): item is QueryEvidence => Boolean(item))
    .filter((item) => {
      if (
        !retrievalPlan.requiresRealGitHub ||
        retrievalPlan.isGenericRepoQuestion ||
        retrievalPlan.crossSourceRelated
      ) {
        return true;
      }

      return item.score >= 0.18;
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, params.limit ?? 6);
}

export function shouldPreferRealGitHub(question: string, artifacts: SourceArtifact[]): boolean {
  return isRepoRelatedQuestion(question, realGitHubRepositories(artifacts));
}

export function describeRetrievalRuntime() {
  return {
    mode: process.env.DATABASE_URL ? "hybrid-pgvector-ready" : "hybrid-file-fallback",
    rankSignals: [
      "vector similarity",
      "keyword overlap",
      "recency",
      "source type",
      "graph relevance",
      "evidence confidence",
    ],
    pgvectorConfigured: Boolean(process.env.DATABASE_URL),
  };
}

export function evidenceConfidence(score: number, evidenceCount: number): EvidenceConfidence {
  if (evidenceCount === 0) {
    return "insufficient";
  }

  if (score >= 0.52 && evidenceCount >= 2) {
    return "high";
  }

  if (score >= 0.34) {
    return "medium";
  }

  if (score >= 0.18) {
    return "low";
  }

  return "insufficient";
}

function keywordOverlap(question: string, content: string): number {
  const stopWords = new Set([
    "the",
    "a",
    "an",
    "and",
    "or",
    "what",
    "were",
    "was",
    "is",
    "in",
    "this",
    "that",
    "made",
    "to",
    "of",
  ]);
  const questionTerms = question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((term) => term && !stopWords.has(term));
  const contentTerms = new Set(
    content
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );

  if (questionTerms.length === 0) {
    return 0;
  }

  const matches = questionTerms.filter((term) => contentTerms.has(term)).length;
  return matches / questionTerms.length;
}

function recencyBoost(updatedAt: string): number {
  const updated = new Date(updatedAt).getTime();

  if (!Number.isFinite(updated)) {
    return 0;
  }

  const ageDays = Math.max(0, (Date.now() - updated) / 86_400_000);
  return Math.max(0, 1 - ageDays / 30);
}

function sourceTypeBoost(sourceType: string, question: string): number {
  const normalized = question.toLowerCase();

  if (
    /\b(repo|repository|github|issue|issues|pr|prs|pull request|pull requests|code|stale|owner)\b/.test(
      normalized,
    ) &&
    sourceType === "GITHUB"
  ) {
    return 1;
  }

  if (normalized.includes("customer") && ["SLACK", "MEETING_TRANSCRIPT"].includes(sourceType)) {
    return 1;
  }

  if (
    /\b(slack|blocker|blockers|decision|decisions|discuss|discussing|team update|promise|promises|channel|thread|message|messages|pricing)\b/.test(
      normalized,
    ) &&
    sourceType === "SLACK"
  ) {
    return 1;
  }

  if (normalized.includes("engineering") && ["GITHUB", "LINEAR", "JIRA"].includes(sourceType)) {
    return 1;
  }

  if (normalized.includes("roadmap") && ["NOTION", "LINEAR", "JIRA"].includes(sourceType)) {
    return 1;
  }

  return 0.35;
}

function planRetrieval(
  question: string,
  artifacts: SourceArtifact[],
  sourceScope: QuerySourceScope = "all",
  activeRepo?: string,
) {
  const realGitHubArtifacts = artifacts.filter(isRealGitHubArtifact);
  const realSlackArtifacts = artifacts.filter(isRealSlackArtifact);
  const realArtifacts = artifacts.filter(isRealArtifact);
  const demoArtifacts = artifacts.filter((artifact) => !isRealArtifact(artifact));
  const repositories = realGitHubRepositories(artifacts);
  const repoRelated = isRepoRelatedQuestion(question, repositories);
  const slackRelated = isSlackRelatedQuestion(question);
  const crossSourceRelated = isCrossSourceQuestion(question, repositories);
  const intent = queryIntent(question);
  const requiresRealGitHub =
    sourceScope === "current_repo" ||
    sourceScope === "real_github" ||
    sourceScope === "github_slack" ||
    (sourceScope === "all" &&
      (repoRelated || crossSourceRelated) &&
      realGitHubArtifacts.length > 0);
  const requiresRealSlack =
    sourceScope === "github_slack" ||
    sourceScope === "real_slack" ||
    (["all", "all_real"].includes(sourceScope) &&
      (slackRelated || crossSourceRelated) &&
      realSlackArtifacts.length > 0);
  const currentRepo = activeRepo ?? repositories[0];
  const scopedRealGitHubArtifacts = realGitHubArtifacts.filter((artifact) =>
    sourceScope === "current_repo" && currentRepo
      ? artifact.metadata.repository === currentRepo
      : true,
  );
  const intentArtifacts = scopedRealGitHubArtifacts.filter((artifact) =>
    artifactMatchesIntent(artifact, intent),
  );
  const githubArtifactsForIntent =
    intentArtifacts.length > 0 || intentRequiresSpecificEvidence(intent)
      ? intentArtifacts
      : scopedRealGitHubArtifacts;
  const crossSourceArtifacts = [...githubArtifactsForIntent, ...realSlackArtifacts];
  const allowedArtifacts =
    sourceScope === "demo"
      ? demoArtifacts
      : sourceScope === "github_slack"
        ? crossSourceArtifacts
        : sourceScope === "all_real"
          ? requiresRealSlack
            ? crossSourceRelated
              ? crossSourceArtifacts
              : realSlackArtifacts
            : requiresRealGitHub
              ? githubArtifactsForIntent
              : realArtifacts
          : requiresRealSlack
            ? crossSourceRelated
              ? crossSourceArtifacts
              : realSlackArtifacts
            : requiresRealGitHub
              ? githubArtifactsForIntent
              : artifacts;

  return {
    allowedArtifactIds: new Set(allowedArtifacts.map((artifact) => artifact.id)),
    requiresRealGitHub,
    repositories,
    isGenericRepoQuestion: isGenericRepoQuestion(question),
    intent,
    crossSourceRelated,
  };
}

function isRealGitHubArtifact(artifact: SourceArtifact): boolean {
  return (
    artifact.sourceType === "GITHUB" &&
    (artifact.metadata.dataMode === "real" || artifact.metadata.integrationMode === "real")
  );
}

function isRealSlackArtifact(artifact: SourceArtifact): boolean {
  return (
    artifact.sourceType === "SLACK" &&
    (artifact.metadata.dataMode === "real" || artifact.metadata.integrationMode === "real")
  );
}

function isRealArtifact(artifact: SourceArtifact): boolean {
  return artifact.metadata.dataMode === "real" || artifact.metadata.integrationMode === "real";
}

function realGitHubRepositories(artifacts: SourceArtifact[]): string[] {
  return Array.from(
    new Set(
      artifacts
        .filter(isRealGitHubArtifact)
        .map((artifact) => artifact.metadata.repository)
        .filter((repository): repository is string => typeof repository === "string"),
    ),
  );
}

function isRepoRelatedQuestion(question: string, repositories: string[]): boolean {
  const normalized = question.toLowerCase();
  const repoPattern =
    /\b(repo|repository|github|issue|issues|pr|prs|pull request|pull requests|code|stale work|owner|app|routes|explain)\b/;

  return (
    repoPattern.test(normalized) ||
    repositories.some((repository) => normalized.includes(repository.toLowerCase()))
  );
}

function isSlackRelatedQuestion(question: string): boolean {
  return /\b(slack|blocker|blockers|decision|decisions|discuss|discussing|team update|promise|promises|channel|thread|message|messages|pricing)\b/.test(
    question.toLowerCase(),
  );
}

function isCrossSourceQuestion(question: string, repositories: string[]): boolean {
  const normalized = question.toLowerCase();
  const asksForConnection =
    /\b(relate|related|connect|connected|link|linked|discuss|discussed|mentioned|about)\b/.test(
      normalized,
    );
  return (
    asksForConnection &&
    isSlackRelatedQuestion(question) &&
    isRepoRelatedQuestion(question, repositories)
  );
}

function isGenericRepoQuestion(question: string): boolean {
  const normalized = question.toLowerCase();
  return [
    "what does this repo contain",
    "what does this repository contain",
    "what does this repo do",
    "what does this repository do",
    "what is this app",
    "explain this repo",
    "explain this repository",
    "what routes exist",
    "what changed recently",
    "what should engineering focus on",
    "which issues are stale",
    "which prs",
    "which pull requests",
  ].some((term) => normalized.includes(term));
}

function realGitHubBoost(artifact: SourceArtifact, plan: ReturnType<typeof planRetrieval>): number {
  if (!plan.requiresRealGitHub) {
    return isRealGitHubArtifact(artifact) ? 0.4 : 0;
  }

  if (!isRealGitHubArtifact(artifact)) {
    return 0;
  }

  return plan.repositories.includes(String(artifact.metadata.repository)) ? 1 : 0.85;
}

function artifactIntentBoost(artifact: SourceArtifact, question: string): number {
  const normalizedQuestion = question.toLowerCase();
  const artifactText = `${artifact.title} ${artifact.body}`.toLowerCase();
  const isPullRequestQuestion = /\b(pr|prs|pull request|pull requests)\b/.test(normalizedQuestion);
  const isIssueQuestion = /\b(issue|issues|bug|bugs|stale|owner)\b/.test(normalizedQuestion);
  const isPullRequestArtifact =
    artifact.metadata.isPullRequest === true ||
    /\b(pr|pull request)\b/.test(artifactText) ||
    artifact.kind === "PULL_REQUEST";
  const isIssueArtifact =
    artifact.kind === "ISSUE" ||
    /\b(issue|bug)\b/.test(artifactText) ||
    artifact.metadata.isIssue === true;

  if (isPullRequestQuestion) {
    return isPullRequestArtifact ? 1 : 0;
  }

  if (isIssueQuestion) {
    return isIssueArtifact && !isPullRequestArtifact ? 1 : 0;
  }

  return 0;
}

function repositoryContentBoost(artifact: SourceArtifact, question: string): number {
  const normalizedQuestion = question.toLowerCase();
  const artifactKind = String(artifact.metadata.artifactKind ?? "");
  const intent = queryIntent(question);
  const isRepoOverviewQuestion =
    /\b(what does this repo contain|what does this repository contain|what does this repo do|what does this repository do|what is this app|explain this repo|explain this repository|repo contain|repository contain|what is in this repo|what is in this repository)\b/.test(
      normalizedQuestion,
    );
  const isAppOverviewQuestion = /\b(what does this app do|what does this project do)\b/.test(
    normalizedQuestion,
  );
  const isRouteQuestion = /\b(route|routes|pages|endpoints)\b/.test(normalizedQuestion);
  const isRecentChangeQuestion = /\b(changed recently|recent changes|what changed)\b/.test(
    normalizedQuestion,
  );

  if (isRepoOverviewQuestion) {
    const priority: Record<string, number> = {
      repository_generated_overview: 1.35,
      repository_readme: 1.2,
      repository_package: 1.05,
      repository_file_tree: 1,
      repository_route: 0.9,
      repository_source_summary: 0.85,
      pull_request: 0.45,
      issue: 0.35,
    };
    return priority[artifactKind] ?? 0;
  }

  if (isAppOverviewQuestion) {
    return ["repository_generated_overview", "repository_readme", "repository_package"].includes(
      artifactKind,
    )
      ? 1
      : 0;
  }

  if (isRouteQuestion) {
    return artifactKind === "repository_route" ? 1 : 0;
  }

  if (isRecentChangeQuestion) {
    const priority: Record<string, number> = {
      pull_request: 1.25,
      issue: 1.1,
      commit: 1,
      repository_generated_overview: 0.35,
    };
    return (
      priority[artifactKind] ??
      (artifact.kind === "PULL_REQUEST" || artifact.kind === "ISSUE" ? 1 : 0)
    );
  }

  if (intent === "stale_work") {
    const priority: Record<string, number> = {
      issue: 1.35,
      pull_request: 1.2,
    };
    return (
      priority[artifactKind] ??
      (artifact.kind === "ISSUE" || artifact.kind === "PULL_REQUEST" ? 1 : 0)
    );
  }

  if (intent === "engineering_focus") {
    const priority: Record<string, number> = {
      issue: 1.3,
      pull_request: 1.2,
      repository_source_summary: 0.65,
      repository_generated_overview: 0.45,
    };
    return (
      priority[artifactKind] ??
      (artifact.kind === "ISSUE" || artifact.kind === "PULL_REQUEST" ? 1 : 0)
    );
  }

  return 0;
}

type QueryIntent =
  | "repo_overview"
  | "recent_changes"
  | "stale_work"
  | "engineering_focus"
  | "general";

function queryIntent(question: string): QueryIntent {
  const normalized = question.toLowerCase();

  if (/\b(stale|blocked|no owner|old issue|inactive pr|needs attention)\b/.test(normalized)) {
    return "stale_work";
  }

  if (
    /\b(changed recently|recent changes|recent prs|recent issues|changelog|latest work|what changed)\b/.test(
      normalized,
    )
  ) {
    return "recent_changes";
  }

  if (
    /\b(engineering focus|should engineering focus|priorities|next work|technical debt|risks)\b/.test(
      normalized,
    )
  ) {
    return "engineering_focus";
  }

  if (
    /\b(what does this repo contain|what does this repository contain|what does this repo do|what does this repository do|what is this app|explain this repo|explain this repository)\b/.test(
      normalized,
    )
  ) {
    return "repo_overview";
  }

  return "general";
}

function artifactMatchesIntent(artifact: SourceArtifact, intent: QueryIntent): boolean {
  const artifactKind = String(artifact.metadata.artifactKind ?? "");
  const kind = artifact.kind;

  if (intent === "repo_overview") {
    return [
      "repository_generated_overview",
      "repository_readme",
      "repository_package",
      "repository_file_tree",
      "repository_route",
      "repository_source_summary",
    ].includes(artifactKind);
  }

  if (intent === "recent_changes") {
    return (
      ["pull_request", "issue", "commit"].includes(artifactKind) ||
      kind === "PULL_REQUEST" ||
      kind === "ISSUE" ||
      kind === "COMMIT"
    );
  }

  if (intent === "stale_work") {
    return (
      ["pull_request", "issue"].includes(artifactKind) ||
      kind === "PULL_REQUEST" ||
      kind === "ISSUE"
    );
  }

  if (intent === "engineering_focus") {
    return (
      [
        "issue",
        "pull_request",
        "repository_source_summary",
        "repository_generated_overview",
      ].includes(artifactKind) ||
      kind === "ISSUE" ||
      kind === "PULL_REQUEST"
    );
  }

  return true;
}

function intentRequiresSpecificEvidence(intent: QueryIntent): boolean {
  return intent === "stale_work" || intent === "recent_changes" || intent === "repo_overview";
}

function confidenceBoost(confidence: EvidenceConfidence): number {
  if (confidence === "high") return 1;
  if (confidence === "medium") return 0.65;
  if (confidence === "low") return 0.35;
  return 0;
}
