import type {
  AiAnswer,
  AlertSeverity,
  AlertStatus,
  AlertType,
  ArtifactCitation,
  AuthenticatedUser,
  EvidenceConfidence,
  FeedbackSignal,
  GraphEdge,
  GraphNode,
  GraphSnapshot,
  IntelligenceAlert,
  IntelligenceDashboard,
  IntelligenceEvidence,
  MemoryQueryResult,
  OperatingReport,
  RiskLevel,
  RiskScore,
  RiskType,
  SourceArtifact,
} from "@/types/company-brain";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { requireScope } from "@/server/auth/session";
import { extractOperationalGraph, getGraphSnapshot } from "@/server/graph/extraction-service";
import { listArtifactsForUser } from "@/server/memory/store";
import {
  getIntelligenceRepository,
  intelligenceId,
  type AlertDraft,
  type OperatingReportDraft,
  type RiskScoreDraft,
} from "./repository";

const reportSections = [
  "What shipped",
  "What changed",
  "Key decisions",
  "Blocked work",
  "Repeated customer pain",
  "Unresolved promises",
  "High-risk customers/projects",
  "Suggested next actions",
];

export async function generateWeeklyOperatingReport(
  user: AuthenticatedUser,
): Promise<OperatingReport> {
  requireScope(user, "reports:read");
  const { graph, artifacts } = await intelligenceContext(user);
  const alerts = await generateIntelligenceAlerts(user);
  const risks = await recalculateRiskScores(user);
  const weekEnd = new Date();
  const weekStart = new Date(weekEnd);
  weekStart.setUTCDate(weekEnd.getUTCDate() - 7);
  const draftSections = buildReportSections({
    organizationId: user.organizationId,
    graph,
    artifacts,
    alerts,
    risks,
  });

  const report = await getIntelligenceRepository().saveReport(user, {
    organizationId: user.organizationId,
    title: `Weekly operating report: ${weekStart.toISOString().slice(0, 10)} to ${weekEnd
      .toISOString()
      .slice(0, 10)}`,
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    summary:
      "Evidence-backed operating review generated from company memory, operational graph, alerts, and risk scores.",
    status: "published",
    generatedById: user.id,
    metadata: {
      graphNodeCount: graph.nodes.length,
      graphEdgeCount: graph.edges.length,
      alertCount: alerts.length,
      riskScoreCount: risks.length,
    },
    sections: draftSections,
  });

  await recordAuditEvent(user, {
    action: "OPERATING_REPORT_GENERATED",
    subjectType: "OperatingReport",
    subjectId: report.id,
    metadata: {
      sectionCount: report.sections.length,
      evidenceCount: report.sections.reduce((count, section) => count + section.evidence.length, 0),
    },
  });

  return report;
}

export async function listOperatingReports(user: AuthenticatedUser): Promise<OperatingReport[]> {
  requireScope(user, "reports:read");
  return getIntelligenceRepository().listReports(user.organizationId);
}

export async function getOperatingReport(
  user: AuthenticatedUser,
  reportId: string,
): Promise<OperatingReport | undefined> {
  requireScope(user, "reports:read");
  return getIntelligenceRepository().getReport(user.organizationId, reportId);
}

export async function generateIntelligenceAlerts(
  user: AuthenticatedUser,
): Promise<IntelligenceAlert[]> {
  requireScope(user, "reports:read");
  const { graph } = await intelligenceContext(user);
  const existingAlerts = await getIntelligenceRepository().listAlerts(user.organizationId);
  const feedback = await getIntelligenceRepository().listFeedback(user.organizationId);
  const drafts = buildAlertDrafts(user.organizationId, graph, existingAlerts, feedback);
  const alerts = await getIntelligenceRepository().upsertAlerts(drafts);

  await recordAuditEvent(user, {
    action: "INTELLIGENCE_ALERTS_GENERATED",
    subjectType: "IntelligenceAlert",
    metadata: {
      generatedCount: alerts.length,
      evidenceCount: alerts.reduce((count, alert) => count + alert.evidence.length, 0),
    },
  });

  return alerts;
}

export async function listIntelligenceAlerts(
  user: AuthenticatedUser,
): Promise<IntelligenceAlert[]> {
  requireScope(user, "reports:read");
  return getIntelligenceRepository().listAlerts(user.organizationId);
}

export async function getIntelligenceAlert(
  user: AuthenticatedUser,
  alertId: string,
): Promise<IntelligenceAlert | undefined> {
  requireScope(user, "reports:read");
  return getIntelligenceRepository().getAlert(user.organizationId, alertId);
}

export async function updateAlertStatus(params: {
  user: AuthenticatedUser;
  alertId: string;
  status: AlertStatus;
}): Promise<IntelligenceAlert | undefined> {
  requireScope(params.user, "reports:read");
  const alert = await getIntelligenceRepository().updateAlertStatus(
    params.user.organizationId,
    params.alertId,
    params.status,
  );

  await recordAuditEvent(params.user, {
    action: "ALERT_STATUS_CHANGED",
    subjectType: "IntelligenceAlert",
    subjectId: params.alertId,
    metadata: { status: params.status },
  });

  return alert;
}

export async function recordAlertFeedback(params: {
  user: AuthenticatedUser;
  alertId: string;
  feedback: FeedbackSignal;
}) {
  requireScope(params.user, "reports:read");
  const feedback = await getIntelligenceRepository().addFeedback(
    params.user,
    params.alertId,
    params.feedback,
  );

  await recordAuditEvent(params.user, {
    action: "ALERT_FEEDBACK_RECORDED",
    subjectType: "AlertFeedback",
    subjectId: feedback.id,
    metadata: params.feedback,
  });

  return feedback;
}

export async function recalculateRiskScores(user: AuthenticatedUser): Promise<RiskScore[]> {
  requireScope(user, "reports:read");
  const { graph } = await intelligenceContext(user);
  const alerts = await getIntelligenceRepository().listAlerts(user.organizationId);
  const scores = buildRiskScores(user.organizationId, graph, alerts);
  const risks = await getIntelligenceRepository().upsertRiskScores(scores);

  await recordAuditEvent(user, {
    action: "RISK_SCORES_RECALCULATED",
    subjectType: "RiskScore",
    metadata: {
      scoreCount: risks.length,
      highOrCriticalCount: risks.filter((risk) => ["high", "critical"].includes(risk.level)).length,
    },
  });

  return risks;
}

export async function listRiskScores(user: AuthenticatedUser): Promise<RiskScore[]> {
  requireScope(user, "reports:read");
  return getIntelligenceRepository().listRiskScores(user.organizationId);
}

export async function getIntelligenceDashboard(
  user: AuthenticatedUser,
): Promise<IntelligenceDashboard> {
  requireScope(user, "reports:read");
  const [alerts, risks, reports] = await Promise.all([
    listIntelligenceAlerts(user),
    listRiskScores(user),
    listOperatingReports(user),
  ]);
  const activeAlerts = alerts.filter((alert) => ["open", "acknowledged"].includes(alert.status));

  return {
    activeAlerts: activeAlerts.slice(0, 5),
    highestRisks: risks.slice(0, 5),
    latestReport: reports[0],
    recommendedNextActions: activeAlerts
      .sort((left, right) => right.confidence - left.confidence)
      .slice(0, 5)
      .map((alert) => alert.suggestedAction),
  };
}

export async function answerIntelligenceQuestion(
  user: AuthenticatedUser,
  question: string,
): Promise<MemoryQueryResult | undefined> {
  const normalized = question.toLowerCase();
  const isIntelligenceQuestion = [
    "going wrong",
    "needs my attention",
    "at risk",
    "disconnected",
    "prioritize",
    "no owner",
    "no follow-up",
    "blocked",
  ].some((phrase) => normalized.includes(phrase));

  if (!isIntelligenceQuestion) {
    return undefined;
  }

  const alerts = (await generateIntelligenceAlerts(user)).filter((alert) =>
    ["open", "acknowledged"].includes(alert.status),
  );
  const risks = await recalculateRiskScores(user);
  const selectedAlerts = selectAlertsForQuestion(normalized, alerts);
  const evidenceAlerts = selectedAlerts.length > 0 ? selectedAlerts : alerts.slice(0, 4);
  const citations = evidenceAlerts.flatMap((alert) => alertToCitations(alert)).slice(0, 6);

  if (citations.length === 0) {
    return insufficientAnswer(question);
  }

  const answer = [
    "Based on closed-loop intelligence signals:",
    ...evidenceAlerts.slice(0, 5).map((alert) => `- ${alert.title}: ${alert.explanation}`),
    ...risks
      .filter((risk) => ["high", "critical"].includes(risk.level))
      .slice(0, 3)
      .map((risk) => `- ${risk.subjectName} risk is ${risk.level}: ${risk.reason}`),
  ].join("\n");

  const result: MemoryQueryResult = {
    question,
    answer,
    citations,
    provider: "intelligence",
    model: "deterministic-closed-loop-v1",
    confidence: citations.some((citation) => citation.confidence === "high") ? "high" : "medium",
    evidenceLabel: "Closed-loop answer traced to alerts, graph evidence, and source artifacts",
    retrievedEvidence: [],
    createdAt: new Date().toISOString(),
  };

  await recordAuditEvent(user, {
    action: "INTELLIGENCE_QUERY_ANSWERED",
    subjectType: "IntelligenceQuery",
    metadata: {
      question,
      alertCount: evidenceAlerts.length,
      citationCount: citations.length,
    },
  });

  return result;
}

async function intelligenceContext(user: AuthenticatedUser): Promise<{
  graph: GraphSnapshot;
  artifacts: SourceArtifact[];
}> {
  let graph = await getGraphSnapshot(user);

  if (graph.nodes.length === 0) {
    await extractOperationalGraph(user);
    graph = await getGraphSnapshot(user);
  }

  return {
    graph,
    artifacts: await listArtifactsForUser(user),
  };
}

function buildAlertDrafts(
  organizationId: string,
  graph: GraphSnapshot,
  existingAlerts: IntelligenceAlert[],
  feedback: Array<{ alertId: string; correct?: boolean; useful?: boolean }>,
): AlertDraft[] {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const drafts: AlertDraft[] = [];
  const add = (draft: Omit<AlertDraft, "confidence"> & { confidence: number }) => {
    if (draft.evidence.length === 0) {
      return;
    }

    drafts.push({
      ...draft,
      confidence: adjustedConfidence(draft.type, draft.confidence, existingAlerts, feedback),
    });
  };

  for (const promise of graph.nodes.filter((node) => node.type === "Promise")) {
    const linkedTask = graph.edges.some(
      (edge) =>
        edge.type === "PROMISE_LINKED_TO_TASK" &&
        (edge.sourceNodeId === promise.id || edge.targetNodeId === promise.id),
    );

    if (!linkedTask) {
      const customerEdge = graph.edges.find(
        (edge) => edge.type === "PROMISE_MADE_TO_CUSTOMER" && edge.targetNodeId === promise.id,
      );
      const customer = customerEdge ? nodeById.get(customerEdge.sourceNodeId) : undefined;
      add(
        alertDraft({
          organizationId,
          type: "CUSTOMER_PROMISE_WITHOUT_TASK",
          severity: "high",
          title: `${promise.name} has no linked task`,
          explanation: `${customer?.name ?? "A customer"} has a promise recorded in the graph, but no task is linked to the promise.`,
          suggestedAction: "Create or link an owner-backed task for the customer promise.",
          confidence: 0.88,
          nodes: [promise, customer].filter((node): node is GraphNode => Boolean(node)),
          edges: [customerEdge].filter((edge): edge is GraphEdge => Boolean(edge)),
        }),
      );
    }
  }

  for (const feature of graph.nodes.filter(
    (node) => node.type === "FeatureRequest" && node.metadata.needsBug === true,
  )) {
    add(
      alertDraft({
        organizationId,
        type: "REPEATED_CUSTOMER_ISSUE_WITHOUT_BUG",
        severity: "high",
        title: `${feature.name} is repeating without a bug`,
        explanation:
          "Multiple customers reported the same issue, but the extracted graph has no bug node linked to it.",
        suggestedAction: "Open a bug and link the affected customer reports.",
        confidence: 0.84,
        nodes: [feature],
        edges: graph.edges.filter((edge) => edge.targetNodeId === feature.id),
      }),
    );
  }

  for (const feature of graph.nodes.filter(
    (node) => node.type === "FeatureRequest" && node.metadata.noCustomerEvidence === true,
  )) {
    add(
      alertDraft({
        organizationId,
        type: "ROADMAP_ITEM_WITHOUT_CUSTOMER_EVIDENCE",
        severity: "medium",
        title: `${feature.name} has no customer evidence`,
        explanation:
          "This roadmap item is present in company memory, but no customer request edge supports it.",
        suggestedAction:
          "Validate the roadmap item with customer evidence or move it out of the milestone.",
        confidence: 0.74,
        nodes: [feature],
        edges: [],
      }),
    );
  }

  for (const edge of graph.edges.filter((item) => item.type === "PROJECT_BLOCKED_BY_ISSUE")) {
    const project = nodeById.get(edge.sourceNodeId);
    const issue = nodeById.get(edge.targetNodeId);
    const isSlackRaisedBlocker = edge.metadata.relationship === "raised_in_slack";
    const hasCrossSourceGitHubLink = graph.edges.some(
      (item) =>
        item.metadata.crossSource === true &&
        (item.sourceNodeId === edge.sourceNodeId ||
          item.sourceNodeId === edge.targetNodeId ||
          item.targetNodeId === edge.sourceNodeId ||
          item.targetNodeId === edge.targetNodeId),
    );
    const hasFollowUp = graph.edges.some(
      (item) =>
        item.type === "FOLLOWUP_REQUIRED_FOR_CUSTOMER" &&
        (item.sourceNodeId === edge.sourceNodeId || item.targetNodeId === edge.targetNodeId),
    );

    if (isSlackRaisedBlocker && !hasCrossSourceGitHubLink && project && issue) {
      add(
        alertDraft({
          organizationId,
          type: "BLOCKED_PROJECT_WITHOUT_OWNER_FOLLOWUP",
          severity: "medium",
          title: `${issue.name} has no linked GitHub work`,
          explanation: `A Slack blocker was raised in ${project.name}, but SignalNerve did not find linked GitHub issue or pull request evidence.`,
          suggestedAction: "Create or link a GitHub issue for this blocker.",
          confidence: Math.min(edge.confidence, 0.7),
          nodes: [project, issue],
          edges: [edge],
        }),
      );
      continue;
    }

    if (!hasFollowUp && project && issue) {
      add(
        alertDraft({
          organizationId,
          type: "BLOCKED_PROJECT_WITHOUT_OWNER_FOLLOWUP",
          severity: "medium",
          title: `${project.name} is blocked without owner follow-up`,
          explanation: `${project.name} is blocked by ${issue.name}, and no owner follow-up was found in the graph.`,
          suggestedAction:
            "Assign a follow-up owner and connect the blocked project to the mitigation task.",
          confidence: 0.72,
          nodes: [project, issue],
          edges: [edge],
        }),
      );
    }
  }

  for (const decision of graph.nodes.filter((node) => node.type === "Decision")) {
    const hasTask = graph.edges.some(
      (edge) => edge.type === "DECISION_CREATED_TASK" && edge.sourceNodeId === decision.id,
    );

    if (!hasTask) {
      add(
        alertDraft({
          organizationId,
          type: "DECISION_WITHOUT_NEXT_ACTION",
          severity: "medium",
          title: `${decision.name} has no next action`,
          explanation: "A decision was extracted, but the graph does not show a follow-up task.",
          suggestedAction: "Create the next action and link it to the decision.",
          confidence: 0.78,
          nodes: [decision],
          edges: [],
        }),
      );
    }
  }

  for (const task of graph.nodes.filter((node) => node.type === "Task")) {
    add(
      alertDraft({
        organizationId,
        type: "STALE_HIGH_IMPORTANCE_TASK",
        severity: "medium",
        title: `${task.name} needs freshness review`,
        explanation:
          "The task is tied to urgent customer-facing work and still appears open in this week's graph.",
        suggestedAction: "Confirm owner, status, and next update date for the task.",
        confidence: 0.7,
        nodes: [task],
        edges: graph.edges.filter(
          (edge) => edge.sourceNodeId === task.id || edge.targetNodeId === task.id,
        ),
      }),
    );
  }

  for (const customer of graph.nodes.filter(
    (node) => node.type === "Customer" && node.metadata.value === "high",
  )) {
    const unresolvedEdges = graph.edges.filter(
      (edge) =>
        edge.sourceNodeId === customer.id &&
        [
          "PROMISE_MADE_TO_CUSTOMER",
          "BUG_REPORTED_BY_CUSTOMER",
          "CUSTOMER_REQUESTED_FEATURE",
        ].includes(edge.type),
    );

    if (unresolvedEdges.length > 0) {
      add(
        alertDraft({
          organizationId,
          type: "HIGH_VALUE_CUSTOMER_UNRESOLVED_ISSUE",
          severity: "critical",
          title: `${customer.name} has unresolved customer-facing risk`,
          explanation:
            "A high-value customer is connected to unresolved promises, bugs, or repeated requests.",
          suggestedAction: "Review the account and publish a customer-facing recovery plan.",
          confidence: 0.9,
          nodes: [customer],
          edges: unresolvedEdges,
        }),
      );
    }
  }

  for (const codeChange of graph.nodes.filter(
    (node) => node.type === "CodeChange" && node.metadata.disconnectedFromCustomerValue === true,
  )) {
    add(
      alertDraft({
        organizationId,
        type: "ENGINEERING_WORK_DISCONNECTED_FROM_CUSTOMER_VALUE",
        severity: "low",
        title: `${codeChange.name} is disconnected from customer value`,
        explanation:
          "The code change explicitly lacks linked customer, revenue, bug, or roadmap evidence.",
        suggestedAction: "Attach customer value evidence or downgrade the work priority.",
        confidence: 0.83,
        nodes: [codeChange],
        edges: [],
      }),
    );
  }

  return drafts;
}

function buildRiskScores(
  organizationId: string,
  graph: GraphSnapshot,
  alerts: IntelligenceAlert[],
): RiskScoreDraft[] {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const evidenceForNodes = (nodes: GraphNode[]) =>
    nodes.map((node) => ({
      sourceArtifactId: node.sourceArtifactId,
      graphNodeId: node.id,
      quote: node.evidenceQuote,
      confidence: node.confidence,
    }));
  const scoreFor = (params: {
    type: RiskType;
    subject: GraphNode;
    base: number;
    reason: string;
    recommendedAction: string;
  }): RiskScoreDraft => {
    const relatedAlerts = alerts.filter((alert) =>
      alert.relatedGraphNodeIds.includes(params.subject.id),
    );
    const score = Math.min(100, params.base + relatedAlerts.length * 8);
    return {
      organizationId,
      type: params.type,
      subjectType: params.subject.type,
      subjectId: params.subject.id,
      subjectName: params.subject.name,
      score,
      level: riskLevel(score),
      reason: params.reason,
      confidence: Math.min(0.95, params.subject.confidence + relatedAlerts.length * 0.02),
      recommendedAction: params.recommendedAction,
      relatedGraphNodeIds: [params.subject.id],
      relatedArtifactIds: [params.subject.sourceArtifactId],
      evidence: evidenceForNodes([params.subject]),
      metadata: { relatedAlertCount: relatedAlerts.length },
    };
  };
  const scores: RiskScoreDraft[] = [];

  for (const customer of graph.nodes.filter((node) => node.type === "Customer")) {
    const customerAlerts = alerts.filter((alert) =>
      alert.relatedGraphNodeIds.includes(customer.id),
    );
    if (customer.metadata.value === "high" || customerAlerts.length > 0) {
      scores.push(
        scoreFor({
          type: "customer",
          subject: customer,
          base: customer.metadata.value === "high" ? 78 : 55,
          reason: `${customer.name} is connected to ${customerAlerts.length} active customer-facing intelligence signals.`,
          recommendedAction: "Review the account plan and close open customer-facing commitments.",
        }),
      );
    }
  }

  for (const projectEdge of graph.edges.filter(
    (edge) => edge.type === "PROJECT_BLOCKED_BY_ISSUE",
  )) {
    const project = nodeById.get(projectEdge.sourceNodeId);
    if (project) {
      scores.push(
        scoreFor({
          type: "project",
          subject: project,
          base: 72,
          reason: `${project.name} has a graph edge showing blocked work.`,
          recommendedAction: "Assign an owner for the blocker and add a dated mitigation update.",
        }),
      );
    }
  }

  const promiseNodes = graph.nodes.filter((node) => node.type === "Promise");
  for (const promise of promiseNodes) {
    const linkedTask = graph.edges.some(
      (edge) => edge.type === "PROMISE_LINKED_TO_TASK" && edge.sourceNodeId === promise.id,
    );
    scores.push(
      scoreFor({
        type: "promise",
        subject: promise,
        base: linkedTask ? 48 : 82,
        reason: linkedTask
          ? `${promise.name} is linked to task evidence, but still needs delivery tracking.`
          : `${promise.name} has no linked task in the operational graph.`,
        recommendedAction: "Link the promise to an owner-backed task and publish an ETA.",
      }),
    );
  }

  const repeatedIssue = graph.nodes.find((node) => node.metadata.needsBug === true);
  if (repeatedIssue) {
    scores.push(
      scoreFor({
        type: "support",
        subject: repeatedIssue,
        base: 76,
        reason: `${repeatedIssue.name} appears repeatedly without a linked bug.`,
        recommendedAction: "Open a bug and attach the affected customer artifacts.",
      }),
    );
  }

  const staleTask = graph.nodes.find((node) => node.type === "Task");
  if (staleTask) {
    scores.push(
      scoreFor({
        type: "delivery",
        subject: staleTask,
        base: 68,
        reason: `${staleTask.name} is tied to urgent customer-facing work that still needs a fresh owner update.`,
        recommendedAction: "Confirm owner, status, ETA, and the next customer update.",
      }),
    );
  }

  return scores;
}

function buildReportSections(params: {
  organizationId: string;
  graph: GraphSnapshot;
  artifacts: SourceArtifact[];
  alerts: IntelligenceAlert[];
  risks: RiskScore[];
}): OperatingReportDraft["sections"] {
  const { graph, alerts, risks } = params;
  const nodesByType = (type: GraphNode["type"]) => graph.nodes.filter((node) => node.type === type);
  const edgesByType = (type: GraphEdge["type"]) => graph.edges.filter((edge) => edge.type === type);
  const alertEvidence = (type: AlertType) =>
    alerts.filter((alert) => alert.type === type).flatMap((alert) => alert.evidence);
  const sections = [
    sectionDraft(
      "What shipped",
      "Code changes and shipped work surfaced from source-connected engineering artifacts.",
      nodesByType("CodeChange").map(nodeEvidence),
    ),
    sectionDraft(
      "What changed",
      "Roadmap and priority movement detected from planning artifacts and feature nodes.",
      nodesByType("FeatureRequest").map(nodeEvidence),
    ),
    sectionDraft(
      "Key decisions",
      "Decisions extracted from meetings, issues, and planning documents.",
      nodesByType("Decision").map(nodeEvidence),
    ),
    sectionDraft(
      "Blocked work",
      "Projects and tasks with blocker relationships or stale owner signals.",
      [
        ...edgesByType("PROJECT_BLOCKED_BY_ISSUE").map(edgeEvidence),
        ...alertEvidence("STALE_HIGH_IMPORTANCE_TASK"),
      ],
    ),
    sectionDraft(
      "Repeated customer pain",
      "Customer pain that appears across multiple artifacts or graph relationships.",
      [
        ...edgesByType("BUG_REPORTED_BY_CUSTOMER").map(edgeEvidence),
        ...alertEvidence("REPEATED_CUSTOMER_ISSUE_WITHOUT_BUG"),
      ],
    ),
    sectionDraft(
      "Unresolved promises",
      "Customer promises that need linked owner-backed work.",
      alertEvidence("CUSTOMER_PROMISE_WITHOUT_TASK"),
    ),
    sectionDraft(
      "High-risk customers/projects",
      "Highest risk entities based on evidence-backed customer and project risk scores.",
      risks
        .filter((risk) => ["high", "critical"].includes(risk.level))
        .flatMap((risk) =>
          risk.evidence.map((evidence) => ({
            ...evidence,
            metadata: { riskType: risk.type, riskLevel: risk.level },
          })),
        ),
    ),
    sectionDraft(
      "Suggested next actions",
      alerts
        .filter((alert) => ["open", "acknowledged"].includes(alert.status))
        .slice(0, 5)
        .map((alert) => alert.suggestedAction)
        .join(" "),
      alerts.flatMap((alert) => alert.evidence).slice(0, 8),
    ),
  ];

  return sections.map((section, index) => ({ ...section, sortOrder: index }));
}

function sectionDraft(
  title: string,
  summary: string,
  evidence: Array<Omit<IntelligenceEvidence, "id" | "createdAt">>,
) {
  const scopedEvidence = evidence.filter((item) => item.sourceArtifactId).slice(0, 8);

  return {
    title,
    summary: scopedEvidence.length > 0 ? summary : "Insufficient evidence for this section.",
    sortOrder: reportSections.indexOf(title),
    confidence: confidenceLabel(
      scopedEvidence.reduce((best, item) => Math.max(best, item.confidence), 0),
    ),
    metadata: { evidenceCount: scopedEvidence.length },
    evidence: scopedEvidence,
  };
}

function alertDraft(params: {
  organizationId: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  explanation: string;
  suggestedAction: string;
  confidence: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}): Omit<AlertDraft, "confidence"> & { confidence: number } {
  const relatedGraphNodeIds = new Set(params.nodes.map((node) => node.id));

  for (const edge of params.edges) {
    relatedGraphNodeIds.add(edge.sourceNodeId);
    relatedGraphNodeIds.add(edge.targetNodeId);
  }

  const evidence = [...params.nodes.map(nodeEvidence), ...params.edges.map(edgeEvidence)].filter(
    (item) => item.sourceArtifactId,
  );

  return {
    organizationId: params.organizationId,
    type: params.type,
    severity: params.severity,
    title: params.title,
    explanation: params.explanation,
    suggestedAction: params.suggestedAction,
    status: "open",
    confidence: params.confidence,
    dedupeKey: intelligenceId(params.type, params.title),
    relatedGraphNodeIds: [...relatedGraphNodeIds],
    relatedArtifactIds: [...new Set(evidence.map((item) => item.sourceArtifactId))],
    metadata: { evidenceCount: evidence.length },
    evidence,
  };
}

function nodeEvidence(node: GraphNode): Omit<IntelligenceEvidence, "id" | "createdAt"> {
  return {
    sourceArtifactId: node.sourceArtifactId,
    graphNodeId: node.id,
    quote: node.evidenceQuote,
    confidence: node.confidence,
    metadata: { graphNodeType: node.type, graphNodeName: node.name },
  };
}

function edgeEvidence(edge: GraphEdge): Omit<IntelligenceEvidence, "id" | "createdAt"> {
  return {
    sourceArtifactId: edge.sourceArtifactId,
    graphEdgeId: edge.id,
    quote: edge.evidenceQuote,
    confidence: edge.confidence,
    metadata: { graphEdgeType: edge.type },
  };
}

function adjustedConfidence(
  type: AlertType,
  base: number,
  existingAlerts: IntelligenceAlert[],
  feedback: Array<{ alertId: string; correct?: boolean; useful?: boolean }>,
) {
  const alertIds = new Set(
    existingAlerts.filter((alert) => alert.type === type).map((alert) => alert.id),
  );
  const relatedFeedback = feedback.filter((item) => alertIds.has(item.alertId));
  const adjustment = relatedFeedback.reduce((total, item) => {
    if (item.correct === false || item.useful === false) {
      return total - 0.12;
    }

    if (item.correct === true || item.useful === true) {
      return total + 0.05;
    }

    return total;
  }, 0);

  return Math.max(0.3, Math.min(0.98, base + adjustment));
}

function riskLevel(score: number): RiskLevel {
  if (score >= 90) {
    return "critical";
  }

  if (score >= 72) {
    return "high";
  }

  if (score >= 45) {
    return "medium";
  }

  return "low";
}

function confidenceLabel(confidence: number): EvidenceConfidence {
  if (confidence >= 0.82) {
    return "high";
  }

  if (confidence >= 0.62) {
    return "medium";
  }

  if (confidence > 0) {
    return "low";
  }

  return "insufficient";
}

function alertToCitations(alert: IntelligenceAlert): ArtifactCitation[] {
  return alert.evidence.map((evidence) => ({
    artifactId: evidence.sourceArtifactId,
    title: `${alert.type}: ${alert.title}`,
    sourceType: "MEETING_TRANSCRIPT",
    url: `/alerts/${alert.id}`,
    quote: evidence.quote,
    confidence: confidenceLabel(evidence.confidence),
  }));
}

function selectAlertsForQuestion(question: string, alerts: IntelligenceAlert[]) {
  if (question.includes("promise") || question.includes("at risk")) {
    return alerts.filter((alert) => alert.type.includes("PROMISE"));
  }

  if (question.includes("disconnected")) {
    return alerts.filter(
      (alert) => alert.type === "ENGINEERING_WORK_DISCONNECTED_FROM_CUSTOMER_VALUE",
    );
  }

  if (question.includes("prioritize")) {
    return alerts.filter((alert) =>
      [
        "REPEATED_CUSTOMER_ISSUE_WITHOUT_BUG",
        "HIGH_VALUE_CUSTOMER_UNRESOLVED_ISSUE",
        "ROADMAP_ITEM_WITHOUT_CUSTOMER_EVIDENCE",
      ].includes(alert.type),
    );
  }

  if (question.includes("no owner") || question.includes("follow-up")) {
    return alerts.filter((alert) =>
      ["BLOCKED_PROJECT_WITHOUT_OWNER_FOLLOWUP", "DECISION_WITHOUT_NEXT_ACTION"].includes(
        alert.type,
      ),
    );
  }

  if (question.includes("blocked")) {
    return alerts.filter((alert) => alert.type === "BLOCKED_PROJECT_WITHOUT_OWNER_FOLLOWUP");
  }

  return alerts;
}

function insufficientAnswer(question: string): MemoryQueryResult {
  const answer: AiAnswer = {
    answer: "Insufficient evidence to answer from company memory or the operational graph.",
    citations: [],
    provider: "intelligence",
    model: "deterministic-closed-loop-v1",
    confidence: "insufficient",
    evidenceLabel: "No evidence-backed alert, risk score, or graph relationship was found.",
  };

  return {
    ...answer,
    question,
    retrievedEvidence: [],
    createdAt: new Date().toISOString(),
  };
}
