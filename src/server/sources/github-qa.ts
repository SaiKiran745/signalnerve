import type { AuthenticatedUser, SourceArtifact } from "@/types/company-brain";
import { listProposedActions } from "@/server/actions/service";
import { getGraphSnapshot } from "@/server/graph/extraction-service";
import { listIntelligenceAlerts, listRiskScores } from "@/server/intelligence/service";
import {
  listArtifactsForUser,
  listChunks,
  listConnections,
  listEmbeddings,
} from "@/server/memory/store";
import { getGitHubSourceState } from "./github-connection-state";
import { getSlackSourceState } from "./slack-connection-state";

export type GitHubQASummary = {
  artifactCount: number;
  realArtifactCount: number;
  demoArtifactCount: number;
  chunkCount: number;
  embeddingCount: number;
  connectedRepository?: string;
  askCanUseRealGitHub: boolean;
  repoOverviewArtifactCount: number;
  readmeIngested: boolean;
  fileTreeIngested: boolean;
  packageJsonIngested: boolean;
  generatedOverviewIngested: boolean;
  appSourceSummaryCount: number;
  repoOverviewAnswerable: boolean;
  sourceCoverage: {
    issues: number;
    pullRequests: number;
    commentsIncluded: number;
  };
  missingFields: Record<string, number>;
  syncErrors: string[];
  duplicateCount: number;
  lastSyncedAt?: string;
  topLabels: Array<{ label: string; count: number }>;
  topAuthors: Array<{ label: string; count: number }>;
  sampleArtifacts: Array<{ id: string; title: string; url: string; kind: string }>;
  sampleRealArtifacts: Array<{ id: string; title: string; url: string; kind: string }>;
  graphExtraction: {
    hasRun: boolean;
    realNodeCount: number;
    realEdgeCount: number;
  };
  realDataIntelligence: {
    alertCount: number;
    riskCount: number;
    actionCount: number;
  };
  askVerification: Array<{
    question: string;
    answerStatus: "ready" | "missing_evidence";
    citationCount: number;
    realGitHubCitationCount: number;
    demoDataUsed: boolean;
    passed: boolean;
  }>;
  slack: {
    connected: boolean;
    workspaceName?: string;
    selectedChannels: string[];
    artifactCount: number;
    messageCount: number;
    threadCount: number;
    askReady: boolean;
    lastSyncedAt?: string;
    sampleArtifacts: Array<{ id: string; title: string; channel: string }>;
  };
  crossSource: {
    askReady: boolean;
    linkCount: number;
    weakLinkCount: number;
    sampleLinks: Array<{
      source: string;
      target: string;
      relationship: string;
      confidence: number;
    }>;
  };
};

export async function getGitHubQASummary(user: AuthenticatedUser): Promise<GitHubQASummary> {
  const [artifacts, chunks, embeddings, connections, graph, alerts, risks, actions] =
    await Promise.all([
      listArtifactsForUser(user),
      listChunks(user.organizationId),
      listEmbeddings(user.organizationId),
      listConnections(user),
      getGraphSnapshot(user),
      listIntelligenceAlerts(user),
      listRiskScores(user),
      listProposedActions(user),
    ]);
  const githubArtifacts = artifacts.filter((artifact) => artifact.sourceType === "GITHUB");
  const realGithubArtifacts = githubArtifacts.filter(isRealGitHubArtifact);
  const demoGithubArtifacts = githubArtifacts.filter((artifact) => !isRealGitHubArtifact(artifact));
  const repoOverviewArtifacts = realGithubArtifacts.filter(isRepoOverviewArtifact);
  const readmeIngested = repoOverviewArtifacts.some(
    (artifact) => artifact.metadata.artifactKind === "repository_readme",
  );
  const fileTreeIngested = repoOverviewArtifacts.some(
    (artifact) => artifact.metadata.artifactKind === "repository_file_tree",
  );
  const packageJsonIngested = repoOverviewArtifacts.some(
    (artifact) => artifact.metadata.artifactKind === "repository_package",
  );
  const generatedOverviewIngested = repoOverviewArtifacts.some(
    (artifact) => artifact.metadata.artifactKind === "repository_generated_overview",
  );
  const appSourceSummaryCount = repoOverviewArtifacts.filter((artifact) =>
    ["repository_route", "repository_source_summary"].includes(
      String(artifact.metadata.artifactKind ?? ""),
    ),
  ).length;
  const githubArtifactIds = new Set(githubArtifacts.map((artifact) => artifact.id));
  const githubChunks = chunks.filter((chunk) => githubArtifactIds.has(chunk.artifactId));
  const githubChunkIds = new Set(githubChunks.map((chunk) => chunk.id));
  const githubEmbeddings = embeddings.filter((embedding) => githubChunkIds.has(embedding.chunkId));
  const githubConnection = connections.find((connection) => connection.sourceType === "GITHUB");
  const githubState = await getGitHubSourceState(user, connections, artifacts);
  const slackState = await getSlackSourceState(user, connections, artifacts);
  const realSlackArtifacts = artifacts.filter(isRealSlackArtifact);
  const crossSourceEdges = graph.edges.filter((edge) => edge.metadata.crossSource === true);
  const graphNodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const connectedRepository =
    githubState.activeRepo ??
    firstString(githubConnection?.metadata.repositories) ??
    githubConnection?.metadata.repository?.toString() ??
    firstString(
      githubArtifacts.map((artifact) =>
        typeof artifact.metadata.repository === "string" ? artifact.metadata.repository : "",
      ),
    );

  const askVerification = buildAskVerification(realGithubArtifacts, githubChunks);

  return {
    artifactCount: githubArtifacts.length,
    realArtifactCount: realGithubArtifacts.length,
    demoArtifactCount: demoGithubArtifacts.length,
    chunkCount: githubChunks.length,
    embeddingCount: githubEmbeddings.length,
    connectedRepository,
    askCanUseRealGitHub:
      realGithubArtifacts.length > 0 &&
      githubChunks.some((chunk) =>
        realGithubArtifacts.some((artifact) => artifact.id === chunk.artifactId),
      ),
    repoOverviewArtifactCount: repoOverviewArtifacts.length,
    readmeIngested,
    fileTreeIngested,
    packageJsonIngested,
    generatedOverviewIngested,
    appSourceSummaryCount,
    repoOverviewAnswerable:
      (generatedOverviewIngested ||
        readmeIngested ||
        (packageJsonIngested && fileTreeIngested && appSourceSummaryCount > 0)) &&
      githubChunks.some((chunk) =>
        repoOverviewArtifacts.some((artifact) => artifact.id === chunk.artifactId),
      ),
    sourceCoverage: {
      issues: githubArtifacts.filter((artifact) => artifact.kind === "ISSUE").length,
      pullRequests: githubArtifacts.filter((artifact) => artifact.kind === "PULL_REQUEST").length,
      commentsIncluded: githubArtifacts.filter((artifact) => artifact.metadata.commentsIncluded)
        .length,
    },
    missingFields: missingFields(githubArtifacts),
    syncErrors: githubConnection?.lastError ? [githubConnection.lastError] : [],
    duplicateCount: duplicateCount(githubArtifacts),
    lastSyncedAt: githubState.lastSyncedAt ?? githubConnection?.lastSyncedAt,
    topLabels: topValues(
      githubArtifacts.flatMap((artifact) =>
        Array.isArray(artifact.metadata.labels) ? artifact.metadata.labels.map(String) : [],
      ),
      "unlabeled",
    ),
    topAuthors: topValues(
      githubArtifacts.map((artifact) => artifact.author || "deleted-user"),
      "deleted-user",
    ),
    sampleArtifacts: githubArtifacts.slice(0, 6).map((artifact) => ({
      id: artifact.id,
      title: artifact.title,
      url: artifact.url,
      kind: artifact.kind,
    })),
    sampleRealArtifacts: realGithubArtifacts.slice(0, 6).map((artifact) => ({
      id: artifact.id,
      title: artifact.title,
      url: artifact.url,
      kind: artifact.kind,
    })),
    graphExtraction: {
      hasRun: graph.nodes.length > 0,
      realNodeCount: graph.nodes.filter((node) => node.metadata.realData === true).length,
      realEdgeCount: graph.edges.filter((edge) => edge.metadata.githubReference).length,
    },
    realDataIntelligence: {
      alertCount: alerts.filter((alert) => intersects(alert.relatedArtifactIds, githubArtifactIds))
        .length,
      riskCount: risks.filter((risk) => intersects(risk.relatedArtifactIds, githubArtifactIds))
        .length,
      actionCount: actions.filter((action) =>
        intersects(action.relatedArtifactIds, githubArtifactIds),
      ).length,
    },
    askVerification,
    slack: {
      connected: slackState.connected,
      workspaceName: slackState.workspaceName,
      selectedChannels: slackState.selectedChannels,
      artifactCount: slackState.artifactCount,
      messageCount: slackState.messageCount,
      threadCount: slackState.threadCount,
      askReady: slackState.askReady,
      lastSyncedAt: slackState.lastSyncedAt,
      sampleArtifacts: realSlackArtifacts.slice(0, 6).map((artifact) => ({
        id: artifact.id,
        title: artifact.title,
        channel:
          typeof artifact.metadata.channelName === "string" ? artifact.metadata.channelName : "",
      })),
    },
    crossSource: {
      askReady: realGithubArtifacts.length > 0 && realSlackArtifacts.length > 0,
      linkCount: crossSourceEdges.length,
      weakLinkCount: crossSourceEdges.filter(
        (edge) => edge.confidence < 0.7 || edge.metadata.confidenceLabel === "weak",
      ).length,
      sampleLinks: crossSourceEdges.slice(0, 6).map((edge) => ({
        source: graphNodesById.get(edge.sourceNodeId)?.name ?? "Slack context",
        target: graphNodesById.get(edge.targetNodeId)?.name ?? "GitHub work",
        relationship:
          typeof edge.metadata.relationship === "string"
            ? edge.metadata.relationship
            : edge.type.toLowerCase(),
        confidence: edge.confidence,
      })),
    },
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

function isRepoOverviewArtifact(artifact: SourceArtifact): boolean {
  return [
    "repository_readme",
    "repository_generated_overview",
    "repository_file_tree",
    "repository_package",
    "repository_config",
    "repository_route",
    "repository_source_summary",
  ].includes(String(artifact.metadata.artifactKind ?? ""));
}

function firstString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return value.find((item): item is string => typeof item === "string" && item.length > 0);
  }

  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function missingFields(artifacts: SourceArtifact[]): Record<string, number> {
  const fields = {
    title: 0,
    body: 0,
    author: 0,
    url: 0,
    labels: 0,
    assignees: 0,
  };

  for (const artifact of artifacts) {
    if (!artifact.title) fields.title += 1;
    if (!artifact.body) fields.body += 1;
    if (!artifact.author) fields.author += 1;
    if (!artifact.url) fields.url += 1;
    if (
      ["ISSUE", "PULL_REQUEST"].includes(artifact.kind) &&
      (!Array.isArray(artifact.metadata.labels) || artifact.metadata.labels.length === 0)
    ) {
      fields.labels += 1;
    }
    if (
      ["ISSUE", "PULL_REQUEST"].includes(artifact.kind) &&
      (!Array.isArray(artifact.metadata.assignees) || artifact.metadata.assignees.length === 0)
    ) {
      fields.assignees += 1;
    }
  }

  return fields;
}

function duplicateCount(artifacts: SourceArtifact[]): number {
  const seen = new Set<string>();
  let duplicates = 0;

  for (const artifact of artifacts) {
    const key = artifact.externalId;
    if (seen.has(key)) {
      duplicates += 1;
    }
    seen.add(key);
  }

  return duplicates;
}

function topValues(values: string[], fallback: string): Array<{ label: string; count: number }> {
  const counts = new Map<string, number>();

  for (const value of values) {
    counts.set(value || fallback, (counts.get(value || fallback) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, count]) => ({ label, count }));
}

function intersects(values: string[], candidates: Set<string>): boolean {
  return values.some((value) => candidates.has(value));
}

function buildAskVerification(
  realArtifacts: SourceArtifact[],
  chunks: Awaited<ReturnType<typeof listChunks>>,
): GitHubQASummary["askVerification"] {
  const realArtifactIds = new Set(realArtifacts.map((artifact) => artifact.id));
  const realChunks = chunks.filter((chunk) => realArtifactIds.has(chunk.artifactId));
  const specs = [
    {
      question: "What does this repo contain?",
      kinds: [
        "repository_generated_overview",
        "repository_readme",
        "repository_file_tree",
        "repository_package",
        "repository_source_summary",
        "repository_route",
      ],
    },
    {
      question: "What changed recently in this repo?",
      kinds: ["pull_request", "issue"],
      sourceKinds: ["PULL_REQUEST", "ISSUE"],
    },
    {
      question: "What routes exist in this app?",
      kinds: ["repository_route"],
    },
    {
      question: "Which issues or PRs are stale?",
      kinds: ["issue", "pull_request"],
      sourceKinds: ["ISSUE", "PULL_REQUEST"],
    },
    {
      question: "What should engineering focus on?",
      kinds: ["issue", "pull_request", "repository_source_summary", "repository_file_tree"],
      sourceKinds: ["ISSUE", "PULL_REQUEST"],
    },
  ];

  return specs.map((spec) => {
    const matchingArtifactIds = new Set(
      realArtifacts
        .filter(
          (artifact) =>
            spec.kinds.includes(String(artifact.metadata.artifactKind ?? "")) ||
            spec.sourceKinds?.includes(artifact.kind),
        )
        .map((artifact) => artifact.id),
    );
    const realGitHubCitationCount = realChunks.filter((chunk) =>
      matchingArtifactIds.has(chunk.artifactId),
    ).length;
    const passed = realGitHubCitationCount > 0;

    return {
      question: spec.question,
      answerStatus: passed ? "ready" : "missing_evidence",
      citationCount: realGitHubCitationCount,
      realGitHubCitationCount,
      demoDataUsed: false,
      passed,
    };
  });
}
