import type {
  ActionType,
  ArtifactCitation,
  AuthenticatedUser,
  EvidenceConfidence,
  IntelligenceAlert,
  MemoryQueryResult,
  ProposedAction,
  RiskScore,
} from "@/types/company-brain";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { requireScope } from "@/server/auth/session";
import {
  generateIntelligenceAlerts,
  listIntelligenceAlerts,
  listRiskScores,
  recalculateRiskScores,
} from "@/server/intelligence/service";
import { getActionAdapter } from "./adapters";
import { actionIdFor, getActionRepository, type ProposedActionDraft } from "./repository";

export async function proposeRecommendedActions(
  user: AuthenticatedUser,
): Promise<ProposedAction[]> {
  requireScope(user, "actions:propose");
  const alerts = await generateIntelligenceAlerts(user);
  const risks = await recalculateRiskScores(user);
  const drafts = await buildActionDrafts({
    user,
    alerts,
    risks,
  });
  const actions = await getActionRepository().upsertProposedActions(drafts);

  await recordAuditEvent(user, {
    action: "ACTION_PROPOSED",
    subjectType: "ProposedAction",
    metadata: {
      actionCount: actions.length,
      relatedAlertCount: alerts.length,
      relatedRiskCount: risks.length,
    },
  });

  return actions;
}

export async function proposeActionsForAlert(
  user: AuthenticatedUser,
  alertId: string,
): Promise<ProposedAction[]> {
  requireScope(user, "actions:propose");
  const alerts = await listIntelligenceAlerts(user);
  const alert = alerts.find((item) => item.id === alertId);

  if (!alert || alert.evidence.length === 0) {
    return [];
  }

  const risks = await listRiskScores(user);
  const actions = await getActionRepository().upsertProposedActions(
    await buildActionDrafts({ user, alerts: [alert], risks }),
  );

  await recordAuditEvent(user, {
    action: "ACTION_PROPOSED",
    subjectType: "IntelligenceAlert",
    subjectId: alertId,
    metadata: { actionCount: actions.length },
  });

  return actions;
}

export async function proposeActionsForRisk(
  user: AuthenticatedUser,
  riskScoreId: string,
): Promise<ProposedAction[]> {
  requireScope(user, "actions:propose");
  const risks = await listRiskScores(user);
  const risk = risks.find((item) => item.id === riskScoreId);

  if (!risk || risk.evidence.length === 0) {
    return [];
  }

  const actions = await getActionRepository().upsertProposedActions(
    await buildRiskActionDrafts(user, [risk]),
  );

  await recordAuditEvent(user, {
    action: "ACTION_PROPOSED",
    subjectType: "RiskScore",
    subjectId: riskScoreId,
    metadata: { actionCount: actions.length },
  });

  return actions;
}

export async function listProposedActions(user: AuthenticatedUser): Promise<ProposedAction[]> {
  requireScope(user, "actions:read");
  return getActionRepository().listActions(user.organizationId);
}

export async function getProposedAction(
  user: AuthenticatedUser,
  actionId: string,
): Promise<ProposedAction | undefined> {
  requireScope(user, "actions:read");
  return getActionRepository().getAction(user.organizationId, actionId);
}

export async function editProposedAction(params: {
  user: AuthenticatedUser;
  actionId: string;
  inputPayload: Record<string, unknown>;
}): Promise<ProposedAction | undefined> {
  requireScope(params.user, "actions:edit");
  const action = await getRequiredAction(params.user, params.actionId);

  if (["executed", "executing", "cancelled"].includes(action.status)) {
    throw new Error("Executed or cancelled actions cannot be edited.");
  }

  const adapter = getActionAdapter(action.targetIntegration);
  await adapter.validate(params.inputPayload);
  const previewOutput = await adapter.preview(params.inputPayload, {
    action,
    actorUserId: params.user.id,
    organizationId: params.user.organizationId,
  });
  const updated = await getActionRepository().updatePayload(
    params.user.organizationId,
    params.actionId,
    params.inputPayload,
    previewOutput,
  );

  await recordAuditEvent(params.user, {
    action: "ACTION_EDITED",
    subjectType: "ProposedAction",
    subjectId: params.actionId,
    metadata: { payloadKeys: Object.keys(params.inputPayload) },
  });

  return updated;
}

export async function approveAction(params: {
  user: AuthenticatedUser;
  actionId: string;
  reason?: string;
}): Promise<ProposedAction | undefined> {
  requireScope(params.user, "actions:approve");
  const action = await getRequiredAction(params.user, params.actionId);

  if (!["proposed", "pending_approval"].includes(action.status)) {
    throw new Error("Only proposed actions can be approved.");
  }

  await getActionRepository().addApproval({
    organizationId: params.user.organizationId,
    actionId: params.actionId,
    userId: params.user.id,
    decision: "approved",
    reason: params.reason,
    payloadSnapshot: action.inputPayload,
  });
  const updated = await getActionRepository().updateStatus({
    organizationId: params.user.organizationId,
    actionId: params.actionId,
    status: "approved",
    approvedById: params.user.id,
  });

  await recordAuditEvent(params.user, {
    action: "ACTION_APPROVED",
    subjectType: "ProposedAction",
    subjectId: params.actionId,
    metadata: { reason: params.reason ?? "" },
  });

  return updated;
}

export async function rejectAction(params: {
  user: AuthenticatedUser;
  actionId: string;
  reason?: string;
}): Promise<ProposedAction | undefined> {
  requireScope(params.user, "actions:approve");
  const action = await getRequiredAction(params.user, params.actionId);

  await getActionRepository().addApproval({
    organizationId: params.user.organizationId,
    actionId: params.actionId,
    userId: params.user.id,
    decision: "rejected",
    reason: params.reason,
    payloadSnapshot: action.inputPayload,
  });
  const updated = await getActionRepository().updateStatus({
    organizationId: params.user.organizationId,
    actionId: params.actionId,
    status: "rejected",
    rejectionReason: params.reason ?? "",
  });

  await recordAuditEvent(params.user, {
    action: "ACTION_REJECTED",
    subjectType: "ProposedAction",
    subjectId: params.actionId,
    metadata: { reason: params.reason ?? "" },
  });

  return updated;
}

export async function executeApprovedAction(
  user: AuthenticatedUser,
  actionId: string,
): Promise<ProposedAction | undefined> {
  requireScope(user, "actions:execute");
  const action = await getRequiredAction(user, actionId);

  if (action.status !== "approved") {
    throw new Error("Action must be approved before execution.");
  }

  await recordAuditEvent(user, {
    action: "ACTION_EXECUTION_REQUESTED",
    subjectType: "ProposedAction",
    subjectId: actionId,
    metadata: { targetIntegration: action.targetIntegration },
  });

  await getActionRepository().updateStatus({
    organizationId: user.organizationId,
    actionId,
    status: "executing",
  });

  const adapter = getActionAdapter(action.targetIntegration);

  try {
    const result = await adapter.execute(action.inputPayload, {
      action,
      actorUserId: user.id,
      organizationId: user.organizationId,
    });
    await getActionRepository().addExecution({
      organizationId: user.organizationId,
      actionId,
      status: "success",
      adapter: action.targetIntegration,
      requestPayload: action.inputPayload,
      result: result as unknown as Record<string, unknown>,
    });
    const updated = await getActionRepository().updateStatus({
      organizationId: user.organizationId,
      actionId,
      status: "executed",
      executedAt: new Date().toISOString(),
    });

    await recordAuditEvent(user, {
      action: "ACTION_EXECUTED",
      subjectType: "ProposedAction",
      subjectId: actionId,
      metadata: result.metadata,
    });

    return updated;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown execution failure";
    await getActionRepository().addExecution({
      organizationId: user.organizationId,
      actionId,
      status: "failed",
      adapter: action.targetIntegration,
      requestPayload: action.inputPayload,
      result: {},
      errorDetails: message,
    });
    const updated = await getActionRepository().updateStatus({
      organizationId: user.organizationId,
      actionId,
      status: "failed",
      errorDetails: message,
    });

    await recordAuditEvent(user, {
      action: "ACTION_FAILED",
      subjectType: "ProposedAction",
      subjectId: actionId,
      metadata: { errorDetails: message },
    });

    return updated;
  }
}

export async function answerActionQuestion(
  user: AuthenticatedUser,
  question: string,
): Promise<MemoryQueryResult | undefined> {
  const normalized = question.toLowerCase();
  const isActionQuestion = [
    "actions should i take",
    "proposed actions",
    "waiting for approval",
    "executed this week",
    "no action yet",
    "what should we do",
  ].some((phrase) => normalized.includes(phrase));

  if (!isActionQuestion) {
    return undefined;
  }

  let actions = await listProposedActions(user);

  if (actions.length === 0) {
    actions = await proposeRecommendedActions(user);
  }

  const selected =
    normalized.includes("waiting for approval") || normalized.includes("pending")
      ? actions.filter((action) => action.status === "pending_approval")
      : normalized.includes("executed")
        ? actions.filter((action) => action.status === "executed")
        : normalized.includes("no action yet")
          ? []
          : actions.slice(0, 5);

  if (normalized.includes("no action yet")) {
    const alerts = await listIntelligenceAlerts(user);
    const coveredAlertIds = new Set(actions.map((action) => action.relatedAlertId).filter(Boolean));
    const uncoveredAlerts = alerts.filter((alert) => !coveredAlertIds.has(alert.id));
    const citations = uncoveredAlerts.flatMap((alert) =>
      alert.evidence.map((evidence) => ({
        artifactId: evidence.sourceArtifactId,
        title: `No action yet: ${alert.title}`,
        sourceType: "MEETING_TRANSCRIPT" as const,
        url: `/alerts/${alert.id}`,
        quote: evidence.quote,
        confidence: confidenceLabel(evidence.confidence),
      })),
    );

    return {
      question,
      answer:
        citations.length > 0
          ? `These alerts have no proposed action yet:\n${uncoveredAlerts.map((alert) => `- ${alert.title}`).join("\n")}`
          : "No evidence-backed alerts without actions were found.",
      citations,
      provider: "actions",
      model: "deterministic-action-query-v1",
      confidence: citations.length > 0 ? "medium" : "insufficient",
      evidenceLabel:
        citations.length > 0
          ? "Action coverage answer traced to alert evidence."
          : "Insufficient evidence for action coverage gaps.",
      retrievedEvidence: [],
      createdAt: new Date().toISOString(),
    };
  }

  const citations = selected.flatMap(actionToCitations).slice(0, 6);

  if (citations.length === 0) {
    return {
      question,
      answer: "Insufficient evidence to recommend or report actions.",
      citations: [],
      provider: "actions",
      model: "deterministic-action-query-v1",
      confidence: "insufficient",
      evidenceLabel: "No evidence-backed action matched the question.",
      retrievedEvidence: [],
      createdAt: new Date().toISOString(),
    };
  }

  const result: MemoryQueryResult = {
    question,
    answer: [
      "Based on permissioned action proposals:",
      ...selected.map(
        (action) =>
          `- ${action.title} (${action.status}): ${action.description} Preview: ${action.previewOutput.split("\n")[0]}`,
      ),
    ].join("\n"),
    citations,
    provider: "actions",
    model: "deterministic-action-query-v1",
    confidence: citations.some((citation) => citation.confidence === "high") ? "high" : "medium",
    evidenceLabel: "Action answer traced to proposed action evidence and approval status.",
    retrievedEvidence: [],
    createdAt: new Date().toISOString(),
  };

  await recordAuditEvent(user, {
    action: "ACTION_QUERY_ANSWERED",
    subjectType: "ProposedAction",
    metadata: {
      question,
      actionCount: selected.length,
      citationCount: citations.length,
    },
  });

  return result;
}

async function buildActionDrafts(params: {
  user: AuthenticatedUser;
  alerts: IntelligenceAlert[];
  risks: RiskScore[];
}): Promise<ProposedActionDraft[]> {
  const alertDrafts = await Promise.all(
    params.alerts.flatMap((alert) => alertToDraftInputs(params.user, alert, params.risks)),
  );
  const riskDrafts = await buildRiskActionDrafts(
    params.user,
    params.risks.filter((risk) => ["high", "critical"].includes(risk.level)),
  );

  return [...alertDrafts, ...riskDrafts].filter((draft) => draft.evidence.length > 0);
}

async function buildRiskActionDrafts(
  user: AuthenticatedUser,
  risks: RiskScore[],
): Promise<ProposedActionDraft[]> {
  return Promise.all(
    risks.map((risk) => {
      const type: ActionType =
        risk.type === "customer"
          ? "DRAFT_CUSTOMER_EMAIL"
          : risk.type === "project"
            ? "ESCALATE_BLOCKED_PROJECT"
            : risk.type === "promise"
              ? "LINK_PROMISE_TO_TASK"
              : "CREATE_ENGINEERING_TASK";

      return buildDraft(user, {
        type,
        title: `${risk.subjectName}: ${risk.recommendedAction}`,
        description: `Recommended from ${risk.level} ${risk.type} risk: ${risk.reason}`,
        targetIntegration: integrationForAction(type),
        inputPayload: payloadForAction(type, risk.subjectName, risk.recommendedAction, risk.reason),
        relatedRiskScoreId: risk.id,
        relatedGraphNodeIds: risk.relatedGraphNodeIds,
        relatedArtifactIds: risk.relatedArtifactIds,
        confidence: risk.confidence,
        evidence: risk.evidence.map((evidence) => ({
          ...evidence,
          metadata: { riskType: risk.type, riskLevel: risk.level },
        })),
        dedupeKey: actionIdFor("risk", risk.id, type),
      });
    }),
  );
}

function alertToDraftInputs(
  user: AuthenticatedUser,
  alert: IntelligenceAlert,
  risks: RiskScore[],
): Array<Promise<ProposedActionDraft>> {
  const linkedRisk = risks.find((risk) =>
    risk.relatedGraphNodeIds.some((nodeId) => alert.relatedGraphNodeIds.includes(nodeId)),
  );
  const actionTypes = actionTypesForAlert(alert);

  return actionTypes.map((type) =>
    buildDraft(user, {
      type,
      title: titleForAlertAction(type, alert),
      description: `Recommended because ${alert.explanation}`,
      targetIntegration: integrationForAction(type),
      inputPayload: payloadForAction(type, alert.title, alert.suggestedAction, alert.explanation),
      relatedAlertId: alert.id,
      relatedRiskScoreId: linkedRisk?.id,
      relatedGraphNodeIds: alert.relatedGraphNodeIds,
      relatedArtifactIds: alert.relatedArtifactIds,
      confidence: alert.confidence,
      evidence: alert.evidence,
      dedupeKey: actionIdFor("alert", alert.id, type),
    }),
  );
}

async function buildDraft(
  user: AuthenticatedUser,
  params: {
    type: ActionType;
    title: string;
    description: string;
    targetIntegration: string;
    inputPayload: Record<string, unknown>;
    relatedAlertId?: string;
    relatedRiskScoreId?: string;
    relatedReportId?: string;
    relatedGraphNodeIds: string[];
    relatedArtifactIds: string[];
    confidence: number;
    evidence: Array<{
      sourceArtifactId: string;
      graphNodeId?: string;
      graphEdgeId?: string;
      quote: string;
      confidence: number;
      metadata?: Record<string, unknown>;
    }>;
    dedupeKey: string;
  },
): Promise<ProposedActionDraft> {
  const adapter = getActionAdapter(params.targetIntegration);
  const requiredPermissions = adapter.requiredPermissions(params.type);
  const previewOutput = await adapter.preview(params.inputPayload, {
    action: {
      id: "preview",
      organizationId: user.organizationId,
      type: params.type,
      title: params.title,
      description: params.description,
      targetIntegration: params.targetIntegration,
      inputPayload: params.inputPayload,
      previewOutput: "",
      status: "pending_approval",
      requiredPermissions,
      relatedAlertId: params.relatedAlertId,
      relatedRiskScoreId: params.relatedRiskScoreId,
      relatedReportId: params.relatedReportId,
      relatedGraphNodeIds: params.relatedGraphNodeIds,
      relatedArtifactIds: params.relatedArtifactIds,
      evidence: [],
      confidence: params.confidence,
      dedupeKey: params.dedupeKey,
      createdById: user.id,
      auditMetadata: {},
      rejectionReason: "",
      errorDetails: "",
      approvals: [],
      executions: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    actorUserId: user.id,
    organizationId: user.organizationId,
  });

  return {
    organizationId: user.organizationId,
    type: params.type,
    title: params.title,
    description: params.description,
    targetIntegration: params.targetIntegration,
    inputPayload: params.inputPayload,
    previewOutput,
    status: "pending_approval",
    requiredPermissions,
    relatedAlertId: params.relatedAlertId,
    relatedRiskScoreId: params.relatedRiskScoreId,
    relatedReportId: params.relatedReportId,
    relatedGraphNodeIds: params.relatedGraphNodeIds,
    relatedArtifactIds: params.relatedArtifactIds,
    confidence: params.confidence,
    dedupeKey: params.dedupeKey,
    createdById: user.id,
    auditMetadata: adapter.auditMetadata(params.inputPayload),
    evidence: params.evidence.map((evidence) => ({
      sourceArtifactId: evidence.sourceArtifactId,
      graphNodeId: evidence.graphNodeId,
      graphEdgeId: evidence.graphEdgeId,
      quote: evidence.quote,
      confidence: evidence.confidence,
      metadata: evidence.metadata ?? {},
    })),
  };
}

function actionTypesForAlert(alert: IntelligenceAlert): ActionType[] {
  switch (alert.type) {
    case "CUSTOMER_PROMISE_WITHOUT_TASK":
      return ["CREATE_LINEAR_ISSUE", "LINK_PROMISE_TO_TASK"];
    case "REPEATED_CUSTOMER_ISSUE_WITHOUT_BUG":
      return ["CREATE_JIRA_ISSUE", "CREATE_ENGINEERING_TASK"];
    case "BLOCKED_PROJECT_WITHOUT_OWNER_FOLLOWUP":
      return ["ASSIGN_OWNER", "DRAFT_SLACK_MESSAGE"];
    case "HIGH_VALUE_CUSTOMER_UNRESOLVED_ISSUE":
      return ["DRAFT_CUSTOMER_EMAIL", "ESCALATE_BLOCKED_PROJECT"];
    case "DECISION_WITHOUT_NEXT_ACTION":
      return ["CREATE_ENGINEERING_TASK"];
    case "ROADMAP_ITEM_WITHOUT_CUSTOMER_EVIDENCE":
      return ["ADD_REPORT_RECOMMENDATION"];
    case "STALE_HIGH_IMPORTANCE_TASK":
      return ["ASSIGN_OWNER"];
    case "ENGINEERING_WORK_DISCONNECTED_FROM_CUSTOMER_VALUE":
      return ["ADD_REPORT_RECOMMENDATION"];
    default:
      return [];
  }
}

function integrationForAction(type: ActionType): string {
  if (type.includes("LINEAR")) return "linear-demo";
  if (type.includes("JIRA")) return "jira-demo";
  if (type.includes("SLACK") || type === "ESCALATE_BLOCKED_PROJECT") return "slack-demo";
  if (type.includes("EMAIL")) return "email-demo";
  if (type.includes("NOTION") || type === "GENERATE_PRODUCT_SPEC") return "notion-demo";
  if (type === "ADD_REPORT_RECOMMENDATION" || type === "GENERATE_WEEKLY_UPDATE")
    return "report-demo";
  return "linear-demo";
}

function payloadForAction(
  type: ActionType,
  subject: string,
  suggestedAction: string,
  explanation: string,
): Record<string, unknown> {
  return {
    title: titleForPayload(type, subject),
    body: `${suggestedAction}\n\nWhy: ${explanation}`,
    owner: type === "ASSIGN_OWNER" ? "Unassigned operator" : undefined,
    channel:
      type.includes("SLACK") || type === "ESCALATE_BLOCKED_PROJECT" ? "#ops-review" : undefined,
    recipient: type === "DRAFT_CUSTOMER_EMAIL" ? "customer-success@example.com" : undefined,
  };
}

function titleForPayload(type: ActionType, subject: string): string {
  return `${type.replaceAll("_", " ")}: ${subject}`;
}

function titleForAlertAction(type: ActionType, alert: IntelligenceAlert): string {
  return `${titleForPayload(type, alert.title)}`;
}

async function getRequiredAction(
  user: AuthenticatedUser,
  actionId: string,
): Promise<ProposedAction> {
  const action = await getProposedAction(user, actionId);

  if (!action) {
    throw new Error(`Action not found: ${actionId}`);
  }

  return action;
}

function actionToCitations(action: ProposedAction): ArtifactCitation[] {
  return action.evidence.map((evidence) => ({
    artifactId: evidence.sourceArtifactId,
    title: `${action.type}: ${action.title}`,
    sourceType: "MEETING_TRANSCRIPT",
    url: `/actions/${action.id}`,
    quote: evidence.quote,
    confidence: confidenceLabel(evidence.confidence),
  }));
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
