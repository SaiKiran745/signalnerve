import type {
  AuthenticatedUser,
  GraphChainStep,
  GraphEdge,
  GraphEdgeType,
  GraphNode,
  GraphNodeType,
  GraphSnapshot,
  GraphStats,
  SourceArtifact,
} from "@/types/company-brain";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { requireScope } from "@/server/auth/session";
import { listArtifactsForUser } from "@/server/memory/store";
import {
  buildEdge,
  buildEvidence,
  buildNode,
  getGraphRepository,
  type GraphRepository,
} from "./repository";

type NodeDraft = {
  type: GraphNodeType;
  name: string;
  quote: string;
  confidence?: number;
  metadata?: Record<string, unknown>;
};

type EdgeDraft = {
  type: GraphEdgeType;
  sourceName: string;
  sourceType: GraphNodeType;
  targetName: string;
  targetType: GraphNodeType;
  quote: string;
  confidence?: number;
  metadata?: Record<string, unknown>;
};

export type GraphExtractionSummary = {
  nodeCount: number;
  edgeCount: number;
  evidenceCount: number;
};

export async function extractOperationalGraph(
  user: AuthenticatedUser,
): Promise<GraphExtractionSummary> {
  requireScope(user, "graph:read");

  await recordAuditEvent(user, {
    action: "GRAPH_EXTRACTION_REQUESTED",
    subjectType: "Graph",
  });

  const repository = getGraphRepository();
  const artifacts = await listArtifactsForUser(user);
  let nodeCount = 0;
  let edgeCount = 0;
  let evidenceCount = 0;

  for (const artifact of artifacts) {
    const extracted = deterministicExtract(artifact);
    const nodesByKey = new Map<string, GraphNode>();

    for (const draft of extracted.nodes) {
      const node = await repository.upsertNode(
        buildNode({
          organizationId: user.organizationId,
          type: draft.type,
          name: draft.name,
          sourceArtifactId: artifact.id,
          evidenceQuote: draft.quote,
          confidence: draft.confidence,
          metadata: { ...draft.metadata, sourceType: artifact.sourceType },
        }),
      );

      nodesByKey.set(`${draft.type}:${draft.name}`, node);
      await repository.addEvidence(
        buildEvidence({
          organizationId: user.organizationId,
          sourceArtifactId: artifact.id,
          nodeId: node.id,
          quote: draft.quote,
          confidence: node.confidence,
        }),
      );
      nodeCount += 1;
      evidenceCount += 1;
    }

    for (const draft of extracted.edges) {
      const source = nodesByKey.get(`${draft.sourceType}:${draft.sourceName}`);
      const target = nodesByKey.get(`${draft.targetType}:${draft.targetName}`);

      if (!source || !target) {
        continue;
      }

      const edge = await repository.upsertEdge(
        buildEdge({
          organizationId: user.organizationId,
          type: draft.type,
          sourceNodeId: source.id,
          targetNodeId: target.id,
          sourceArtifactId: artifact.id,
          evidenceQuote: draft.quote,
          confidence: draft.confidence,
          metadata: draft.metadata,
        }),
      );

      await repository.addEvidence(
        buildEvidence({
          organizationId: user.organizationId,
          sourceArtifactId: artifact.id,
          edgeId: edge.id,
          quote: draft.quote,
          confidence: edge.confidence,
        }),
      );
      edgeCount += 1;
      evidenceCount += 1;
    }
  }

  await addCrossArtifactEdges(user, repository);

  await recordAuditEvent(user, {
    action: "GRAPH_EXTRACTED",
    subjectType: "Graph",
    metadata: {
      nodeCount,
      edgeCount,
      evidenceCount,
    },
  });

  return { nodeCount, edgeCount, evidenceCount };
}

export async function getGraphSnapshot(user: AuthenticatedUser): Promise<GraphSnapshot> {
  requireScope(user, "graph:read");
  return getGraphRepository().listGraph(user.organizationId);
}

export async function getGraphStats(user: AuthenticatedUser): Promise<GraphStats> {
  const graph = await getGraphSnapshot(user);
  const counts = new Map<GraphNodeType, number>();

  for (const node of graph.nodes) {
    counts.set(node.type, (counts.get(node.type) ?? 0) + 1);
  }

  return {
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    topEntityTypes: [...counts.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((left, right) => right.count - left.count)
      .slice(0, 6),
    lowConfidenceEdges: graph.edges.filter((edge) => edge.confidence < 0.72),
  };
}

export async function getGraphEntityDetail(user: AuthenticatedUser, nodeId: string) {
  const graph = await getGraphSnapshot(user);
  const node = graph.nodes.find((item) => item.id === nodeId);

  if (!node) {
    return undefined;
  }

  const connectedEdges = graph.edges.filter(
    (edge) => edge.sourceNodeId === node.id || edge.targetNodeId === node.id,
  );
  const connectedNodeIds = new Set(
    connectedEdges
      .flatMap((edge) => [edge.sourceNodeId, edge.targetNodeId])
      .filter((id) => id !== node.id),
  );

  return {
    node,
    connectedEdges,
    connectedNodes: graph.nodes.filter((item) => connectedNodeIds.has(item.id)),
    evidence: graph.evidence.filter(
      (evidence) =>
        evidence.nodeId === node.id || connectedEdges.some((edge) => edge.id === evidence.edgeId),
    ),
  };
}

export async function getDemoGraphChain(user: AuthenticatedUser): Promise<GraphChainStep[]> {
  const graph = await getGraphSnapshot(user);
  const orderedNames = [
    "Acme",
    "Reliable CSV exports",
    "Weekly Operating Review",
    "Ship Phase 1 cited memory and graph demo",
    "Review export job logs and mitigation plan",
    "CB-57: Investigate export job timeouts",
    "PR #184: Chunk source artifacts before embedding",
  ];
  const nodes = orderedNames
    .map((name) => graph.nodes.find((node) => node.name === name))
    .filter((node): node is GraphNode => Boolean(node));

  return nodes.map((node, index) => {
    const next = nodes[index + 1];
    const outgoingEdge = next
      ? graph.edges.find((edge) => edge.sourceNodeId === node.id && edge.targetNodeId === next.id)
      : undefined;

    return {
      node,
      outgoingEdge,
      evidence: graph.evidence.find(
        (evidence) => evidence.nodeId === node.id || evidence.edgeId === outgoingEdge?.id,
      ),
    };
  });
}

function deterministicExtract(artifact: SourceArtifact): {
  nodes: NodeDraft[];
  edges: EdgeDraft[];
} {
  const text = `${artifact.title}\n${artifact.body}`;
  const nodes: NodeDraft[] = [];
  const edges: EdgeDraft[] = [];
  const quote = (needle: string) => bestQuote(text, needle);

  if (artifact.sourceType === "GITHUB") {
    addGitHubExtraction(artifact, nodes, edges, quote);
  }

  if (artifact.sourceType === "SLACK" && artifact.metadata.dataMode === "real") {
    addSlackExtraction(artifact, nodes, edges, quote);
  }

  if (text.includes("Acme") || text.includes("CSV export")) {
    for (const customer of ["Acme", "Northstar", "Orbit"]) {
      if (text.includes(customer)) {
        nodes.push({
          type: "Customer",
          name: customer,
          quote: quote(customer),
          confidence: 0.91,
          metadata: customer === "Acme" ? { segment: "enterprise", value: "high" } : {},
        });
        nodes.push({
          type: "Bug",
          name: "CSV export timeouts",
          quote: quote("CSV exports timing out"),
          confidence: 0.88,
        });
        nodes.push({
          type: "FeatureRequest",
          name: "Reliable CSV exports",
          quote: quote("CSV exports timing out"),
          confidence: 0.78,
        });
        edges.push({
          type: "BUG_REPORTED_BY_CUSTOMER",
          sourceType: "Customer",
          sourceName: customer,
          targetType: "Bug",
          targetName: "CSV export timeouts",
          quote: quote("reported CSV exports timing out"),
          confidence: 0.86,
        });
        edges.push({
          type: "CUSTOMER_REQUESTED_FEATURE",
          sourceType: "Customer",
          sourceName: customer,
          targetType: "FeatureRequest",
          targetName: "Reliable CSV exports",
          quote: quote("CSV exports timing out"),
          confidence: 0.75,
        });
      }
    }
  }

  if (text.includes("Promise made") || text.includes("follow up with an ETA")) {
    nodes.push({
      type: "Promise",
      name: "Acme export ETA",
      quote: quote("follow up with an ETA"),
      confidence: 0.9,
    });
    nodes.push({
      type: "FollowUp",
      name: "Confirm Acme export ETA owner",
      quote: quote("follow up with an ETA"),
      confidence: 0.82,
    });
    edges.push({
      type: "PROMISE_MADE_TO_CUSTOMER",
      sourceType: "Customer",
      sourceName: "Acme",
      targetType: "Promise",
      targetName: "Acme export ETA",
      quote: quote("support told Acme"),
      confidence: 0.89,
    });
    edges.push({
      type: "FOLLOWUP_REQUIRED_FOR_CUSTOMER",
      sourceType: "FollowUp",
      sourceName: "Confirm Acme export ETA owner",
      targetType: "Customer",
      targetName: "Acme",
      quote: quote("follow up with an ETA"),
      confidence: 0.81,
    });
  }

  if (text.includes("Globex") || text.includes("automation audit export")) {
    nodes.push({
      type: "Customer",
      name: "Globex",
      quote: quote("Globex"),
      confidence: 0.92,
      metadata: { segment: "enterprise", value: "high" },
    });
    nodes.push({
      type: "Promise",
      name: "Globex automation audit export",
      quote: quote("promised by Sales"),
      confidence: 0.9,
      metadata: { unresolved: true },
    });
    edges.push({
      type: "PROMISE_MADE_TO_CUSTOMER",
      sourceType: "Customer",
      sourceName: "Globex",
      targetType: "Promise",
      targetName: "Globex automation audit export",
      quote: quote("Globex is waiting"),
      confidence: 0.9,
      metadata: { unresolved: true },
    });
  }

  if (text.includes("mobile invite links")) {
    for (const customer of ["Helio", "Nimbus"]) {
      nodes.push({
        type: "Customer",
        name: customer,
        quote: quote(customer),
        confidence: 0.86,
      });
      nodes.push({
        type: "FeatureRequest",
        name: "Reliable mobile invite links",
        quote: quote("mobile invite links failing"),
        confidence: 0.82,
        metadata: { repeatedIssue: true, needsBug: true },
      });
      edges.push({
        type: "CUSTOMER_REQUESTED_FEATURE",
        sourceType: "Customer",
        sourceName: customer,
        targetType: "FeatureRequest",
        targetName: "Reliable mobile invite links",
        quote: quote("reported mobile invite links failing"),
        confidence: 0.8,
        metadata: { repeatedIssue: true, needsBug: true },
      });
    }
  }

  if (text.includes("Weekly operating review") || text.includes("Decisions made this week")) {
    nodes.push({
      type: "Meeting",
      name: "Weekly Operating Review",
      quote: quote("Weekly operating review"),
      confidence: 0.95,
    });
    nodes.push({
      type: "Decision",
      name: "Ship Phase 1 cited memory and graph demo",
      quote: quote("ship Phase 1 with demo adapters"),
      confidence: 0.9,
    });
    edges.push({
      type: "MEETING_CREATED_DECISION",
      sourceType: "Meeting",
      sourceName: "Weekly Operating Review",
      targetType: "Decision",
      targetName: "Ship Phase 1 cited memory and graph demo",
      quote: quote("Decisions made this week"),
      confidence: 0.87,
    });
  }

  if (text.includes("partner portal beta review")) {
    nodes.push({
      type: "Decision",
      name: "Launch partner portal beta review",
      quote: quote("partner portal beta review"),
      confidence: 0.88,
      metadata: { nextActionMissing: true },
    });
  }

  if (text.includes("CB-57") || text.includes("export jobs time out")) {
    nodes.push({
      type: "Issue",
      name: "CB-57: Investigate export job timeouts",
      quote: quote("export jobs time out"),
      confidence: 0.9,
    });
    nodes.push({
      type: "Task",
      name: "Review export job logs and mitigation plan",
      quote: quote("post a mitigation plan"),
      confidence: 0.85,
    });
    nodes.push({
      type: "Project",
      name: "Company Brain Memory Layer",
      quote: quote("Engineering blocker"),
      confidence: 0.72,
    });
    edges.push({
      type: "TASK_LINKED_TO_ISSUE",
      sourceType: "Task",
      sourceName: "Review export job logs and mitigation plan",
      targetType: "Issue",
      targetName: "CB-57: Investigate export job timeouts",
      quote: quote("Follow-up needed"),
      confidence: 0.86,
    });
    edges.push({
      type: "PROJECT_BLOCKED_BY_ISSUE",
      sourceType: "Project",
      sourceName: "Company Brain Memory Layer",
      targetType: "Issue",
      targetName: "CB-57: Investigate export job timeouts",
      quote: quote("Engineering blocker"),
      confidence: 0.68,
    });
  }

  if (text.includes("PR #184") || text.includes("Chunk source artifacts")) {
    nodes.push({
      type: "CodeChange",
      name: "PR #184: Chunk source artifacts before embedding",
      quote: quote("deterministic chunking"),
      confidence: 0.92,
    });
    nodes.push({
      type: "Issue",
      name: "CB-57: Investigate export job timeouts",
      quote: quote("memory search is now unblocked"),
      confidence: 0.62,
    });
    edges.push({
      type: "ISSUE_LINKED_TO_CODE_CHANGE",
      sourceType: "Issue",
      sourceName: "CB-57: Investigate export job timeouts",
      targetType: "CodeChange",
      targetName: "PR #184: Chunk source artifacts before embedding",
      quote: quote("memory search is now unblocked"),
      confidence: 0.64,
    });
  }

  if (text.includes("PR #203") || text.includes("settings color tokens")) {
    nodes.push({
      type: "CodeChange",
      name: "PR #203: Refactor settings color tokens",
      quote: quote("No customer request"),
      confidence: 0.88,
      metadata: { disconnectedFromCustomerValue: true },
    });
  }

  if (text.includes("AI workflow theme generator")) {
    nodes.push({
      type: "FeatureRequest",
      name: "AI workflow theme generator",
      quote: quote("no customer artifact supports it"),
      confidence: 0.76,
      metadata: { roadmapItem: true, noCustomerEvidence: true },
    });
  }

  if (text.includes("Decision: Phase 1 query responses")) {
    nodes.push({
      type: "Decision",
      name: "Require evidence labels on query answers",
      quote: quote("Phase 1 query responses must include"),
      confidence: 0.92,
    });
  }

  return { nodes, edges };
}

function addGitHubExtraction(
  artifact: SourceArtifact,
  nodes: NodeDraft[],
  edges: EdgeDraft[],
  quote: (needle: string) => string,
): void {
  const labels = Array.isArray(artifact.metadata.labels)
    ? artifact.metadata.labels.map((label) => String(label).toLowerCase())
    : [];
  const assignees = Array.isArray(artifact.metadata.assignees)
    ? artifact.metadata.assignees.map((assignee) => String(assignee))
    : [];
  const linkedReferences = Array.isArray(artifact.metadata.linkedReferences)
    ? artifact.metadata.linkedReferences.map(Number).filter(Boolean)
    : [];
  const number =
    typeof artifact.metadata.number === "number" ? artifact.metadata.number : artifact.externalId;
  const isPullRequest =
    artifact.kind === "PULL_REQUEST" || artifact.metadata.isPullRequest === true;
  const nodeType = isPullRequest ? "CodeChange" : classifyGitHubIssue(labels, artifact);
  const nodeName = isPullRequest
    ? `PR #${number}: ${artifact.title}`
    : `${nodeType === "Bug" ? "Bug" : nodeType} #${number}: ${artifact.title}`;

  nodes.push({
    type: nodeType,
    name: nodeName,
    quote: quote(artifact.title),
    confidence: isPullRequest ? 0.86 : 0.82,
    metadata: {
      repository: artifact.metadata.repository,
      labels,
      state: artifact.metadata.state,
      githubNumber: number,
      realData: true,
    },
  });

  if (artifact.author) {
    nodes.push({
      type: "Person",
      name: artifact.author,
      quote: quote(artifact.author),
      confidence: artifact.author === "deleted-user" ? 0.58 : 0.8,
      metadata: { role: "author", realData: true },
    });
    edges.push({
      type: "PERSON_MENTIONED_IN_ARTIFACT",
      sourceType: "Person",
      sourceName: artifact.author,
      targetType: nodeType,
      targetName: nodeName,
      quote: quote(artifact.author),
      confidence: 0.76,
      metadata: { relationship: "authored" },
    });
  }

  for (const assignee of assignees) {
    nodes.push({
      type: "Person",
      name: assignee,
      quote: quote(assignee),
      confidence: 0.78,
      metadata: { role: "assignee", realData: true },
    });
    edges.push({
      type: "PERSON_MENTIONED_IN_ARTIFACT",
      sourceType: "Person",
      sourceName: assignee,
      targetType: nodeType,
      targetName: nodeName,
      quote: quote(assignee),
      confidence: 0.74,
      metadata: { relationship: "assigned" },
    });
  }

  if (isPullRequest) {
    for (const linkedNumber of linkedReferences.filter((linkedNumber) => linkedNumber !== number)) {
      const linkedIssueName = `Issue #${linkedNumber}`;
      nodes.push({
        type: "Issue",
        name: linkedIssueName,
        quote: quote(`#${linkedNumber}`),
        confidence: 0.7,
        metadata: {
          repository: artifact.metadata.repository,
          linkedReference: true,
          realData: true,
        },
      });
      edges.push({
        type: "ISSUE_LINKED_TO_CODE_CHANGE",
        sourceType: "Issue",
        sourceName: linkedIssueName,
        targetType: "CodeChange",
        targetName: nodeName,
        quote: quote(`#${linkedNumber}`),
        confidence: 0.72,
        metadata: { githubReference: linkedNumber },
      });
    }
  }

  if (!isPullRequest && assignees.length === 0) {
    nodes.push({
      type: "FollowUp",
      name: `Assign owner for #${number}`,
      quote: quote("Assignees: none"),
      confidence: 0.74,
      metadata: { noOwner: true, realData: true },
    });
    edges.push({
      type: "FOLLOWUP_REQUIRED_FOR_CUSTOMER",
      sourceType: "FollowUp",
      sourceName: `Assign owner for #${number}`,
      targetType: nodeType,
      targetName: nodeName,
      quote: quote("Assignees: none"),
      confidence: 0.65,
      metadata: { noOwner: true },
    });
  }

  if (/decision\s*:|decided|we will/i.test(artifact.body)) {
    nodes.push({
      type: "Decision",
      name: `Decision in GitHub #${number}`,
      quote: quote("decision"),
      confidence: 0.68,
      metadata: { source: "github-comment-or-body", realData: true },
    });
  }
}

function addSlackExtraction(
  artifact: SourceArtifact,
  nodes: NodeDraft[],
  edges: EdgeDraft[],
  quote: (needle: string) => string,
): void {
  const channelName =
    typeof artifact.metadata.channelName === "string" ? artifact.metadata.channelName : "Slack";
  const author =
    typeof artifact.metadata.authorDisplayName === "string"
      ? artifact.metadata.authorDisplayName
      : artifact.author;
  const artifactKind = String(artifact.metadata.artifactKind ?? "slack_message");
  const text = `${artifact.title}\n${artifact.body}`;
  const isDecision =
    artifactKind === "slack_decision_candidate" || /\b(decision|decided|approved)\b/i.test(text);
  const isBlocker =
    artifactKind === "slack_blocker_candidate" || /\b(blocked|blocker|stuck|risk)\b/i.test(text);
  const contextName = `#${channelName}`;

  nodes.push({
    type: "Document",
    name: contextName,
    quote: quote(channelName),
    confidence: 0.78,
    metadata: {
      source: "slack-channel",
      channelId: artifact.metadata.channelId,
      channelName,
      realData: true,
    },
  });

  if (author) {
    nodes.push({
      type: "Person",
      name: author,
      quote: quote(author),
      confidence: 0.74,
      metadata: { source: "slack-author", realData: true },
    });
    edges.push({
      type: "PERSON_MENTIONED_IN_ARTIFACT",
      sourceType: "Person",
      sourceName: author,
      targetType: "Document",
      targetName: contextName,
      quote: quote(author),
      confidence: 0.68,
      metadata: { relationship: "posted_in_slack_channel" },
    });
  }

  if (isDecision) {
    const decisionName = `Decision discussed in #${channelName}`;
    nodes.push({
      type: "Decision",
      name: decisionName,
      quote: quote("decision"),
      confidence: 0.7,
      metadata: { source: "slack", realData: true, needsReview: true },
    });
    edges.push({
      type: "MEETING_CREATED_DECISION",
      sourceType: "Document",
      sourceName: contextName,
      targetType: "Decision",
      targetName: decisionName,
      quote: quote("decision"),
      confidence: 0.62,
      metadata: { relationship: "discussed_in_slack" },
    });
  }

  if (isBlocker) {
    const issueName = `Blocker discussed in #${channelName}`;
    nodes.push({
      type: "Issue",
      name: issueName,
      quote: quote("blocked"),
      confidence: 0.72,
      metadata: { source: "slack", realData: true, needsReview: true },
    });
    nodes.push({
      type: "FollowUp",
      name: `Follow up on ${issueName}`,
      quote: quote("blocker"),
      confidence: 0.64,
      metadata: { source: "slack", realData: true },
    });
    edges.push({
      type: "PROJECT_BLOCKED_BY_ISSUE",
      sourceType: "Document",
      sourceName: contextName,
      targetType: "Issue",
      targetName: issueName,
      quote: quote("blocked"),
      confidence: 0.64,
      metadata: { relationship: "raised_in_slack" },
    });
    edges.push({
      type: "FOLLOWUP_REQUIRED_FOR_CUSTOMER",
      sourceType: "FollowUp",
      sourceName: `Follow up on ${issueName}`,
      targetType: "Issue",
      targetName: issueName,
      quote: quote("blocker"),
      confidence: 0.58,
      metadata: { relationship: "needs_owner_review" },
    });
  }
}

function classifyGitHubIssue(labels: string[], artifact: SourceArtifact): GraphNodeType {
  const text = `${artifact.title} ${artifact.body}`.toLowerCase();

  if (labels.some((label) => ["bug", "defect", "regression"].includes(label))) return "Bug";
  if (labels.some((label) => ["feature", "enhancement", "request"].includes(label))) {
    return "FeatureRequest";
  }
  if (labels.some((label) => ["task", "chore"].includes(label))) return "Task";
  if (/\bbug\b|error|failure|broken|regression|crash/.test(text)) return "Bug";
  if (/feature|enhancement|request/.test(text)) return "FeatureRequest";

  return "Issue";
}

async function addCrossArtifactEdges(
  user: AuthenticatedUser,
  repository: GraphRepository,
): Promise<void> {
  await addCrossSourceGitHubSlackEdges(user, repository);

  const graph = await repository.listGraph(user.organizationId);
  const find = (name: string) => graph.nodes.find((node) => node.name === name);
  const meeting = find("Weekly Operating Review");
  const feature = find("Reliable CSV exports");
  const decision = find("Ship Phase 1 cited memory and graph demo");
  const task = find("Review export job logs and mitigation plan");
  const issue = find("CB-57: Investigate export job timeouts");

  if (feature && meeting) {
    await link(
      repository,
      user.organizationId,
      feature,
      meeting,
      "FEATURE_REQUEST_LINKED_TO_REVENUE",
      0.66,
    );
  }

  if (decision && task) {
    await link(repository, user.organizationId, decision, task, "DECISION_CREATED_TASK", 0.82);
  }

  if (issue && task) {
    const promise = find("Acme export ETA");

    if (promise) {
      await link(repository, user.organizationId, promise, task, "PROMISE_LINKED_TO_TASK", 0.74);
    }
  }
}

async function addCrossSourceGitHubSlackEdges(
  user: AuthenticatedUser,
  repository: GraphRepository,
): Promise<void> {
  const artifacts = await listArtifactsForUser(user);
  const graph = await repository.listGraph(user.organizationId);
  const realSlackArtifacts = artifacts.filter(isRealSlackArtifact);
  const realGitHubArtifacts = artifacts
    .filter(isRealGitHubArtifact)
    .filter(
      (artifact) =>
        ["issue", "pull_request"].includes(String(artifact.metadata.artifactKind ?? "")) ||
        artifact.kind === "ISSUE" ||
        artifact.kind === "PULL_REQUEST",
    );

  for (const slackArtifact of realSlackArtifacts) {
    const channelName =
      typeof slackArtifact.metadata.channelName === "string"
        ? slackArtifact.metadata.channelName
        : "Slack";
    const slackNode = graph.nodes.find((node) => node.name === `#${channelName}`);

    if (!slackNode) {
      continue;
    }

    const matches = realGitHubArtifacts
      .map((githubArtifact) => matchSlackToGitHub(slackArtifact, githubArtifact))
      .filter((match): match is CrossSourceMatch => Boolean(match))
      .sort((left, right) => right.confidence - left.confidence)
      .slice(0, 3);

    for (const match of matches) {
      const targetName = githubGraphNodeName(match.githubArtifact);
      const targetNode = graph.nodes.find((node) => node.name === targetName);

      if (!targetNode) {
        continue;
      }

      const edge = await link(
        repository,
        user.organizationId,
        slackNode,
        targetNode,
        match.githubArtifact.kind === "PULL_REQUEST"
          ? "ISSUE_LINKED_TO_CODE_CHANGE"
          : "TASK_LINKED_TO_ISSUE",
        match.confidence,
        {
          crossArtifact: true,
          crossSource: true,
          relationship: match.relationship,
          confidenceLabel: match.confidence < 0.7 ? "weak" : "strong",
          slackArtifactId: slackArtifact.id,
          githubArtifactId: match.githubArtifact.id,
          signal: match.signal,
        },
        match.quote,
        slackArtifact.id,
      );

      await repository.addEvidence(
        buildEvidence({
          organizationId: user.organizationId,
          sourceArtifactId: match.githubArtifact.id,
          edgeId: edge.id,
          quote: match.githubArtifact.title,
          confidence: match.confidence,
          metadata: {
            crossSource: true,
            relationship: match.relationship,
            pairedSlackArtifactId: slackArtifact.id,
          },
        }),
      );
    }
  }
}

type CrossSourceMatch = {
  githubArtifact: SourceArtifact;
  relationship: string;
  confidence: number;
  signal: string;
  quote: string;
};

function matchSlackToGitHub(
  slackArtifact: SourceArtifact,
  githubArtifact: SourceArtifact,
): CrossSourceMatch | undefined {
  const slackText = `${slackArtifact.title}\n${slackArtifact.body}`.toLowerCase();
  const repository =
    typeof githubArtifact.metadata.repository === "string"
      ? githubArtifact.metadata.repository
      : "";
  const number =
    typeof githubArtifact.metadata.number === "number"
      ? githubArtifact.metadata.number
      : Number(githubArtifact.externalId);
  const relationship =
    githubArtifact.kind === "PULL_REQUEST"
      ? "slack_thread_discusses_pull_request"
      : "slack_thread_discusses_github_issue";

  if (repository && slackText.includes(`github.com/${repository.toLowerCase()}`)) {
    return {
      githubArtifact,
      relationship,
      confidence: 0.86,
      signal: "github_url",
      quote: bestQuote(slackArtifact.body, repository),
    };
  }

  if (Number.isFinite(number) && new RegExp(`#${number}\\b`).test(slackText)) {
    return {
      githubArtifact,
      relationship,
      confidence: 0.82,
      signal: "issue_or_pr_number",
      quote: bestQuote(slackArtifact.body, `#${number}`),
    };
  }

  if (repository && slackText.includes(repository.split("/").at(-1)?.toLowerCase() ?? "")) {
    return {
      githubArtifact,
      relationship: "slack_blocker_related_to_repo",
      confidence: 0.66,
      signal: "repo_name",
      quote: bestQuote(slackArtifact.body, repository),
    };
  }

  const overlap = keywordOverlapScore(slackText, githubArtifact.title.toLowerCase());
  if (overlap >= 0.35) {
    return {
      githubArtifact,
      relationship,
      confidence: 0.58,
      signal: "keyword_overlap",
      quote: bestQuote(slackArtifact.body, githubArtifact.title.split(/\s+/)[0] ?? ""),
    };
  }

  return undefined;
}

function githubGraphNodeName(artifact: SourceArtifact): string {
  const labels = Array.isArray(artifact.metadata.labels)
    ? artifact.metadata.labels.map((label) => String(label).toLowerCase())
    : [];
  const number =
    typeof artifact.metadata.number === "number" ? artifact.metadata.number : artifact.externalId;
  const isPullRequest =
    artifact.kind === "PULL_REQUEST" || artifact.metadata.isPullRequest === true;
  const nodeType = isPullRequest ? "CodeChange" : classifyGitHubIssue(labels, artifact);

  return isPullRequest
    ? `PR #${number}: ${artifact.title}`
    : `${nodeType === "Bug" ? "Bug" : nodeType} #${number}: ${artifact.title}`;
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

function keywordOverlapScore(left: string, right: string): number {
  const terms = new Set(
    right
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((term) => term.length > 3),
  );
  if (terms.size === 0) {
    return 0;
  }
  const matches = [...terms].filter((term) => left.includes(term)).length;
  return matches / terms.size;
}

async function link(
  repository: GraphRepository,
  organizationId: string,
  source: GraphNode,
  target: GraphNode,
  type: GraphEdgeType,
  confidence: number,
  metadata: Record<string, unknown> = { crossArtifact: true },
  evidenceQuote = source.evidenceQuote,
  sourceArtifactId = source.sourceArtifactId,
): Promise<GraphEdge> {
  const edge = await repository.upsertEdge(
    buildEdge({
      organizationId,
      type,
      sourceNodeId: source.id,
      targetNodeId: target.id,
      sourceArtifactId,
      evidenceQuote,
      confidence,
      metadata,
    }),
  );

  await repository.addEvidence(
    buildEvidence({
      organizationId,
      sourceArtifactId,
      edgeId: edge.id,
      quote: evidenceQuote,
      confidence,
      metadata,
    }),
  );

  return edge;
}

function bestQuote(text: string, needle: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);

  return (
    sentences.find((sentence) => sentence.toLowerCase().includes(needle.toLowerCase())) ??
    sentences[0] ??
    text.slice(0, 240)
  ).slice(0, 320);
}
