import type {
  AgentTask,
  ArtifactCitation,
  AuditEventView,
  AuthenticatedUser,
  CommandCenterSummary,
  DemoNarrative,
  GraphEdge,
  GraphNode,
  IntelligenceAlert,
  MemoryQueryResult,
  OperatingWorkflow,
  OperatingWorkflowEvidence,
  OperatingWorkflowRun,
  ProposedAction,
  RiskScore,
  RoleOperatingView,
  RoleView,
  SourceArtifact,
  WorkflowType,
} from "@/types/company-brain";
import { recordAuditEvent, listInMemoryAuditEvents } from "@/server/audit/audit-log";
import { getAuthPasswordReadiness, requireScope } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { extractOperationalGraph, getGraphSnapshot } from "@/server/graph/extraction-service";
import {
  generateIntelligenceAlerts,
  generateWeeklyOperatingReport,
  listIntelligenceAlerts,
  listOperatingReports,
  listRiskScores,
  recalculateRiskScores,
} from "@/server/intelligence/service";
import { syncAllSources } from "@/server/memory/ingestion-service";
import { listArtifactsForUser, resetMemoryStore } from "@/server/memory/store";
import { describeRetrievalRuntime } from "@/server/memory/retrieval";
import {
  approveAction,
  executeApprovedAction,
  listProposedActions,
  proposeRecommendedActions,
} from "@/server/actions/service";
import { getActionRepository } from "@/server/actions/repository";
import { getGraphRepository } from "@/server/graph/repository";
import { getIntelligenceRepository } from "@/server/intelligence/repository";
import { getStorageRuntime } from "@/server/runtime/storage-mode";
import { getFeatureFlags } from "@/server/runtime/feature-flags";
import { getOperatingRepository, type WorkflowRunDraft } from "./repository";

export const workflowDefinitions: Array<
  Omit<OperatingWorkflow, "organizationId" | "createdAt" | "updatedAt">
> = [
  {
    id: "workflow_weekly_leadership_review",
    type: "WEEKLY_LEADERSHIP_REVIEW",
    title: "Weekly leadership review",
    description: "Review company health, risks, decisions, promises, and pending approvals.",
    cadence: "weekly",
    metadata: { audience: "founder" },
  },
  {
    id: "workflow_product_planning",
    type: "PRODUCT_PLANNING",
    title: "Product planning",
    description:
      "Turn customer pain, feature requests, and roadmap gaps into a cited planning brief.",
    cadence: "weekly",
    metadata: { audience: "product" },
  },
  {
    id: "workflow_sprint_planning",
    type: "SPRINT_PLANNING",
    title: "Sprint planning",
    description: "Summarize blockers, bugs, stale tasks, and customer-linked engineering work.",
    cadence: "weekly",
    metadata: { audience: "engineering" },
  },
  {
    id: "workflow_customer_risk_review",
    type: "CUSTOMER_RISK_REVIEW",
    title: "Customer risk review",
    description: "Find high-risk customers, unresolved promises, and follow-up actions.",
    cadence: "weekly",
    metadata: { audience: "customer-success" },
  },
  {
    id: "workflow_support_escalation_review",
    type: "SUPPORT_ESCALATION_REVIEW",
    title: "Support escalation review",
    description: "Cluster repeated issues and generate escalation candidates.",
    cadence: "weekly",
    metadata: { audience: "support" },
  },
  {
    id: "workflow_roadmap_evidence_review",
    type: "ROADMAP_EVIDENCE_REVIEW",
    title: "Roadmap evidence review",
    description: "Separate customer-backed roadmap work from unsupported roadmap ideas.",
    cadence: "biweekly",
    metadata: { audience: "product" },
  },
  {
    id: "workflow_postmortem_generation",
    type: "POSTMORTEM_GENERATION",
    title: "Postmortem generation",
    description: "Create an evidence-backed incident/postmortem outline from memory and graph.",
    cadence: "as-needed",
    metadata: { audience: "engineering" },
  },
  {
    id: "workflow_investor_update_prep",
    type: "INVESTOR_UPDATE_PREP",
    title: "Investor update prep",
    description:
      "Prepare a cited update across shipped work, risks, customer signal, and next actions.",
    cadence: "monthly",
    metadata: { audience: "founder" },
  },
];

type RoleFilterSet = {
  title: string;
  priorities: string[];
  alertTypes: string[];
  riskTypes: RiskScore["type"][];
  actionTypes: string[];
  nodeTypes: GraphNode["type"][];
};

export async function ensureOperatingWorkflows(
  user: AuthenticatedUser,
): Promise<OperatingWorkflow[]> {
  requireScope(user, "reports:read");
  const now = new Date().toISOString();
  return getOperatingRepository().upsertWorkflows(
    workflowDefinitions.map((workflow) => ({
      ...workflow,
      organizationId: user.organizationId,
      createdAt: now,
      updatedAt: now,
    })),
  );
}

export async function listWorkflows(user: AuthenticatedUser): Promise<OperatingWorkflow[]> {
  await ensureOperatingWorkflows(user);
  return getOperatingRepository().listWorkflows(user.organizationId);
}

export async function getWorkflow(
  user: AuthenticatedUser,
  workflowId: string,
): Promise<OperatingWorkflow | undefined> {
  await ensureOperatingWorkflows(user);
  return getOperatingRepository().getWorkflow(user.organizationId, workflowId);
}

export async function runWorkflow(
  user: AuthenticatedUser,
  workflowType: WorkflowType,
): Promise<OperatingWorkflowRun> {
  requireScope(user, "reports:read");
  await ensureOperatingWorkflows(user);
  const workflow = await getOperatingRepository().getWorkflowByType(
    user.organizationId,
    workflowType,
  );
  const context = await operatingContext(user);
  const actions =
    context.actions.length > 0 ? context.actions : await proposeRecommendedActions(user);
  const selected = selectWorkflowSignals(
    workflowType,
    context.alerts,
    context.risks,
    actions,
    context.nodes,
  );
  const steps = buildWorkflowSteps(workflowType, selected, context.artifacts, context.edges);

  if (steps.every((step) => step.evidence.length === 0)) {
    throw new Error("Insufficient evidence to run workflow.");
  }

  await recordAuditEvent(user, {
    action: "WORKFLOW_RUN_CREATED",
    subjectType: "OperatingWorkflow",
    subjectId: workflow?.id,
    metadata: { workflowType },
  });

  const run = await getOperatingRepository().saveWorkflowRun({
    organizationId: user.organizationId,
    workflowId: workflow?.id,
    type: workflowType,
    title: `${workflow?.title ?? workflowType} run`,
    brief: buildWorkflowBrief(workflowType, selected),
    status: "generated",
    createdById: user.id,
    relatedAlertIds: selected.alerts.map((alert) => alert.id),
    relatedRiskScoreIds: selected.risks.map((risk) => risk.id),
    relatedActionIds: selected.actions.map((action) => action.id),
    metadata: { demoData: true, generatedBy: "deterministic-operating-workflow-v1" },
    steps,
    actionIds: selected.actions.map((action) => action.id),
  });

  await recordAuditEvent(user, {
    action: "WORKFLOW_RUN_COMPLETED",
    subjectType: "OperatingWorkflowRun",
    subjectId: run.id,
    metadata: {
      workflowType,
      stepCount: run.steps.length,
      evidenceCount: run.evidence.length,
      actionCount: run.actions.length,
    },
  });

  return run;
}

export async function listWorkflowRuns(user: AuthenticatedUser): Promise<OperatingWorkflowRun[]> {
  requireScope(user, "reports:read");
  return getOperatingRepository().listWorkflowRuns(user.organizationId);
}

export async function getWorkflowRun(
  user: AuthenticatedUser,
  runId: string,
): Promise<OperatingWorkflowRun | undefined> {
  requireScope(user, "reports:read");
  return getOperatingRepository().getWorkflowRun(user.organizationId, runId);
}

export async function getCommandCenterSummary(
  user: AuthenticatedUser,
): Promise<CommandCenterSummary> {
  const context = await operatingContext(user);
  const activeAlerts = context.alerts.filter((alert) =>
    ["open", "acknowledged"].includes(alert.status),
  );
  const pendingActions = context.actions.filter((action) => action.status === "pending_approval");
  const recentExecutedActions = context.actions
    .filter((action) => action.status === "executed")
    .slice(0, 5);
  const recentDecisions = context.nodes.filter((node) => node.type === "Decision").slice(0, 5);
  const blockedProjects = context.nodes.filter((node) => node.type === "Project").slice(0, 5);
  const unresolvedPromises = context.nodes.filter((node) => node.type === "Promise").slice(0, 5);
  const repeatedCustomerIssues = context.nodes
    .filter((node) => node.type === "Bug" || node.metadata.needsBug === true)
    .slice(0, 5);
  const topRisks = context.risks.slice(0, 5);
  const healthScore = Math.max(
    0,
    100 -
      activeAlerts.length * 6 -
      topRisks.filter((risk) => risk.level === "critical").length * 10,
  );

  return {
    health: {
      score: healthScore,
      label:
        healthScore > 80
          ? "healthy"
          : healthScore > 65
            ? "watch"
            : healthScore > 45
              ? "at_risk"
              : "critical",
      summary: `${activeAlerts.length} active alerts, ${pendingActions.length} pending approvals, ${topRisks.length} tracked risks.`,
    },
    activeAlerts: activeAlerts.slice(0, 6),
    highestRisks: topRisks,
    pendingActions: pendingActions.slice(0, 6),
    latestReport: context.reports[0],
    recentDecisions,
    blockedProjects,
    unresolvedPromises,
    repeatedCustomerIssues,
    recommendedNextActions: pendingActions.slice(0, 5),
    recentExecutedActions,
    activity: (await listActivity(user)).slice(0, 10),
    demoNarrative: buildDemoNarrative(
      context.artifacts.length,
      context.nodes.length,
      activeAlerts.length,
      pendingActions.length,
    ),
  };
}

export async function getRoleOperatingView(
  user: AuthenticatedUser,
  role: RoleView,
): Promise<RoleOperatingView> {
  const context = await operatingContext(user);
  const includes = roleFilters(role);
  return {
    role,
    title: includes.title,
    priorities: includes.priorities,
    alerts: context.alerts
      .filter((alert) => includes.alertTypes.some((type) => alert.type.includes(type)))
      .slice(0, 8),
    risks: context.risks.filter((risk) => includes.riskTypes.includes(risk.type)).slice(0, 8),
    actions: context.actions
      .filter((action) => includes.actionTypes.some((type) => action.type.includes(type)))
      .slice(0, 8),
    graphNodes: context.nodes.filter((node) => includes.nodeTypes.includes(node.type)).slice(0, 10),
    report: context.reports[0],
  };
}

export async function runAgentTask(
  user: AuthenticatedUser,
  task: AgentTask,
): Promise<MemoryQueryResult> {
  const context = await operatingContext(user);
  const workflowType = agentTaskWorkflow(task);
  const run = await runWorkflow(user, workflowType);
  const actions =
    task === "propose_actions_for_unresolved_alerts"
      ? await proposeRecommendedActions(user)
      : context.actions;
  const citations = [
    ...run.evidence.map(workflowEvidenceCitation),
    ...actions.flatMap((action) =>
      action.evidence.map((evidence) => actionEvidenceCitation(action, evidence)),
    ),
  ].slice(0, 8);

  if (citations.length === 0) {
    return insufficientOperatingAnswer("Insufficient evidence to complete this operating task.");
  }

  await recordAuditEvent(user, {
    action: "OPERATING_QUERY_ANSWERED",
    subjectType: "AgentTask",
    metadata: { task, workflowRunId: run.id, citationCount: citations.length },
  });

  return {
    question: task,
    answer: `${run.title}\n\n${run.brief}\n\nProposed next steps:\n${actions
      .slice(0, 5)
      .map((action) => `- ${action.title} (${action.status})`)
      .join("\n")}`,
    citations,
    provider: "operating-system",
    model: "deterministic-command-center-v1",
    confidence: "high",
    evidenceLabel:
      "Agent workspace answer traced to workflow evidence, alerts, risks, and actions.",
    retrievedEvidence: [],
    relatedAlerts: context.alerts.slice(0, 6),
    relatedRisks: context.risks.slice(0, 6),
    relatedActions: actions.slice(0, 6),
    relatedGraphNodes: context.nodes.slice(0, 8),
    createdAt: new Date().toISOString(),
  };
}

export async function answerOperatingQuestion(
  user: AuthenticatedUser,
  question: string,
): Promise<MemoryQueryResult | undefined> {
  const normalized = question.toLowerCase();
  const task = normalized.includes("weekly leadership")
    ? "prepare_weekly_company_update"
    : normalized.includes("product planning")
      ? "prepare_product_planning_brief"
      : normalized.includes("focus on today") || normalized.includes("founder-level")
        ? "prepare_weekly_company_update"
        : undefined;

  if (task) {
    return runAgentTask(user, task);
  }

  if (
    ![
      "what changed since",
      "risks have no actions",
      "actions are waiting on me",
      "customers need follow-up",
    ].some((phrase) => normalized.includes(phrase))
  ) {
    return undefined;
  }

  const summary = await getCommandCenterSummary(user);
  const citations = [
    ...summary.activeAlerts.flatMap((alert) =>
      alert.evidence.map((evidence) => alertEvidenceCitation(alert, evidence)),
    ),
    ...summary.pendingActions.flatMap((action) =>
      action.evidence.map((evidence) => actionEvidenceCitation(action, evidence)),
    ),
  ].slice(0, 8);

  if (citations.length === 0) {
    return insufficientOperatingAnswer("Insufficient evidence to answer from the command center.");
  }

  await recordAuditEvent(user, {
    action: "OPERATING_QUERY_ANSWERED",
    subjectType: "CommandCenter",
    metadata: { question, citationCount: citations.length },
  });

  return {
    question,
    answer: [
      `Company health is ${summary.health.label} (${summary.health.score}/100).`,
      summary.health.summary,
      "Top attention items:",
      ...summary.activeAlerts.slice(0, 4).map((alert) => `- ${alert.title}`),
      "Pending approvals:",
      ...summary.pendingActions.slice(0, 4).map((action) => `- ${action.title}`),
    ].join("\n"),
    citations,
    provider: "operating-system",
    model: "deterministic-command-center-v1",
    confidence: "high",
    evidenceLabel: "Operating answer traced to alerts, risks, actions, and source evidence.",
    retrievedEvidence: [],
    relatedAlerts: summary.activeAlerts.slice(0, 6),
    relatedRisks: summary.highestRisks.slice(0, 6),
    relatedActions: summary.pendingActions.slice(0, 6),
    relatedGraphNodes: [
      ...summary.recentDecisions,
      ...summary.blockedProjects,
      ...summary.unresolvedPromises,
      ...summary.repeatedCustomerIssues,
    ].slice(0, 8),
    createdAt: new Date().toISOString(),
  };
}

export async function runCompanyBrainDemo(user: AuthenticatedUser): Promise<CommandCenterSummary> {
  await resetMemoryStore(user);
  await getGraphRepository().reset(user.organizationId);
  await getIntelligenceRepository().reset(user.organizationId);
  await getActionRepository().reset(user.organizationId);
  await getOperatingRepository().reset(user.organizationId);
  await syncAllSources(user);
  await extractOperationalGraph(user);
  await generateIntelligenceAlerts(user);
  await recalculateRiskScores(user);
  await generateWeeklyOperatingReport(user);
  const actions = await proposeRecommendedActions(user);
  const demoAction = actions.find((action) => action.evidence.length > 0);
  if (demoAction) {
    await approveAction({
      user,
      actionId: demoAction.id,
      reason: "Guided demo approval for mock execution.",
    });
    await executeApprovedAction(user, demoAction.id);
  }
  await runWorkflow(user, "WEEKLY_LEADERSHIP_REVIEW");
  await recordAuditEvent(user, {
    action: "DEMO_MODE_RUN",
    subjectType: "DemoMode",
    metadata: { demoData: true },
  });
  return getCommandCenterSummary(user);
}

export async function listActivity(
  user: AuthenticatedUser,
  filters: { action?: string; subjectType?: string } = {},
): Promise<AuditEventView[]> {
  requireScope(user, "reports:read");

  if (process.env.MEMORY_REPOSITORY === "file" || !process.env.DATABASE_URL) {
    return listInMemoryAuditEvents()
      .filter((event) => event.organizationId === user.organizationId)
      .map((event, index) => ({
        id: `memory-audit-${index}`,
        organizationId: event.organizationId,
        actorUserId: event.actorUserId,
        action: event.action,
        subjectType: event.subjectType,
        subjectId: event.subjectId,
        metadata: event.metadata ?? {},
        createdAt: event.createdAt,
      }))
      .filter((event) => !filters.action || event.action === filters.action)
      .filter((event) => !filters.subjectType || event.subjectType === filters.subjectType)
      .reverse();
  }

  const events = await prisma.auditLog.findMany({
    where: {
      organizationId: user.organizationId,
      action: filters.action ? (filters.action as never) : undefined,
      subjectType: filters.subjectType,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return events.map((event) => ({
    id: event.id,
    organizationId: event.organizationId,
    actorUserId: event.actorUserId ?? undefined,
    action: event.action,
    subjectType: event.subjectType,
    subjectId: event.subjectId ?? undefined,
    metadata: jsonObject(event.metadata),
    createdAt: event.createdAt.toISOString(),
  }));
}

export function getSettingsSummary(user: AuthenticatedUser) {
  const authPassword = getAuthPasswordReadiness();
  const flags = getFeatureFlags();
  const databaseReady = Boolean(process.env.DATABASE_URL);
  const realGitHubIngestionEnabled = process.env.ALLOW_REAL_GITHUB_INGESTION === "true";
  const aiProvider = process.env.AI_PROVIDER ?? "mock";
  const aiReady = aiProvider === "openai" ? Boolean(process.env.OPENAI_API_KEY) : true;

  return {
    organization: {
      id: user.organizationId,
      name: "Local Demo Organization",
    },
    storage: getStorageRuntime(),
    currentUser: user,
    auth: {
      mode: process.env.AUTH_MODE ?? "demo",
      provider: user.authProvider ?? "demo",
      demoFallbackEnabled: process.env.AUTH_MODE !== "required",
      passwordReady: authPassword.ready,
      defaultDevPasswordUsed: authPassword.isDefault,
      warnings: authPassword.warnings,
      supportedRoles: ["admin", "operator", "viewer"],
      trustedHeaders: [
        "x-company-brain-user-id",
        "x-company-brain-org-id",
        "x-company-brain-email",
        "x-company-brain-role",
      ],
    },
    retrieval: describeRetrievalRuntime(),
    featureFlags: flags,
    productionReadiness: {
      hostedPostgresConnected: databaseReady,
      prismaMigrationsApplied: databaseReady,
      strongAuthPasswordSet: authPassword.ready && !authPassword.isDefault,
      authSessionSecretSet: Boolean(process.env.AUTH_SESSION_SECRET),
      appUrlConfigured: Boolean(process.env.NEXT_PUBLIC_APP_URL),
      realGitHubIngestionEnabled,
      aiProviderConfigured: aiReady,
      defaultDevPasswordNotUsed: !authPassword.isDefault,
      demoDataHiddenFromAsk: flags.hideDemoDataFromAsk,
    },
    permissionPolicy: {
      proposing: "OWNER, ADMIN, and operator/MEMBER can propose/edit actions in placeholder auth.",
      approval: "OWNER, ADMIN, and operator/MEMBER can approve, reject, and execute actions.",
      execution: "No action executes without explicit human approval.",
    },
    dataRetention:
      "Placeholder: retention policies will be configurable in a later security phase.",
    actionApprovalPolicy:
      "All meaningful actions require preview, optional edit, approval, execution, and audit trail.",
    integrationMode:
      "Demo/mock execution is active. GitHub has a token-based real-ready sync path; Slack, Linear/Jira, Notion, meetings, support, and email remain adapter-ready demos.",
  };
}

async function operatingContext(user: AuthenticatedUser) {
  let graph = await getGraphSnapshot(user);
  if (graph.nodes.length === 0) {
    await extractOperationalGraph(user);
    graph = await getGraphSnapshot(user);
  }
  let alerts = await listIntelligenceAlerts(user);
  if (alerts.length === 0) alerts = await generateIntelligenceAlerts(user);
  let risks = await listRiskScores(user);
  if (risks.length === 0) risks = await recalculateRiskScores(user);
  const actions = await listProposedActions(user);
  return {
    artifacts: await listArtifactsForUser(user),
    nodes: graph.nodes,
    edges: graph.edges,
    alerts,
    risks,
    reports: await listOperatingReports(user),
    actions,
  };
}

function selectWorkflowSignals(
  type: WorkflowType,
  alerts: IntelligenceAlert[],
  risks: RiskScore[],
  actions: ProposedAction[],
  nodes: GraphNode[],
) {
  const role = workflowRole(type);
  const filters = roleFilters(role);
  return {
    alerts: alerts
      .filter((alert) => filters.alertTypes.some((item) => alert.type.includes(item)))
      .slice(0, 6),
    risks: risks.filter((risk) => filters.riskTypes.includes(risk.type)).slice(0, 6),
    actions: actions
      .filter((action) => filters.actionTypes.some((item) => action.type.includes(item)))
      .slice(0, 6),
    nodes: nodes.filter((node) => filters.nodeTypes.includes(node.type)).slice(0, 8),
  };
}

function buildWorkflowSteps(
  type: WorkflowType,
  selected: ReturnType<typeof selectWorkflowSignals>,
  artifacts: SourceArtifact[],
  edges: GraphEdge[],
): WorkflowRunDraft["steps"] {
  const artifactEvidence = artifacts.slice(0, 2).map((artifact) => ({
    sourceArtifactId: artifact.id,
    quote: artifact.body.slice(0, 240),
    confidence: artifact.confidence === "high" ? 0.9 : 0.72,
    metadata: { sourceType: artifact.sourceType },
  }));
  const alertEvidence = selected.alerts.flatMap((alert) =>
    alert.evidence.map((evidence) => ({ ...evidence, metadata: { alertType: alert.type } })),
  );
  const riskEvidence = selected.risks.flatMap((risk) =>
    risk.evidence.map((evidence) => ({ ...evidence, metadata: { riskType: risk.type } })),
  );
  const nodeEvidence = selected.nodes.map((node) => ({
    sourceArtifactId: node.sourceArtifactId,
    graphNodeId: node.id,
    quote: node.evidenceQuote,
    confidence: node.confidence,
    metadata: { nodeType: node.type },
  }));
  const edgeEvidence = edges.slice(0, 3).map((edge) => ({
    sourceArtifactId: edge.sourceArtifactId,
    graphEdgeId: edge.id,
    quote: edge.evidenceQuote,
    confidence: edge.confidence,
    metadata: { edgeType: edge.type },
  }));

  return [
    {
      title: "Situation",
      summary: `Workflow ${type} gathered memory, graph, alert, risk, and action context.`,
      sortOrder: 0,
      status: "generated",
      metadata: {},
      evidence: [...alertEvidence, ...artifactEvidence].slice(0, 8),
    },
    {
      title: "Evidence and graph",
      summary: "Relevant graph entities and relationships were selected for the operating brief.",
      sortOrder: 1,
      status: "generated",
      metadata: {},
      evidence: [...nodeEvidence, ...edgeEvidence].slice(0, 8),
    },
    {
      title: "Risks and actions",
      summary:
        "Risks and proposed actions were linked so the workflow can move from insight to approval.",
      sortOrder: 2,
      status: "generated",
      metadata: { actionCount: selected.actions.length },
      evidence: [...riskEvidence, ...selected.actions.flatMap((action) => action.evidence)].slice(
        0,
        8,
      ),
    },
  ];
}

function buildWorkflowBrief(
  type: WorkflowType,
  selected: ReturnType<typeof selectWorkflowSignals>,
) {
  return [
    `${type.replaceAll("_", " ")} generated from evidence-backed company memory.`,
    `${selected.alerts.length} relevant alerts, ${selected.risks.length} risks, ${selected.actions.length} actions, and ${selected.nodes.length} graph entities were included.`,
    "No action is executed by this workflow; actions remain approval-gated.",
  ].join(" ");
}

function workflowRole(type: WorkflowType): RoleView {
  if (["PRODUCT_PLANNING", "ROADMAP_EVIDENCE_REVIEW"].includes(type)) return "product";
  if (["SPRINT_PLANNING", "POSTMORTEM_GENERATION"].includes(type)) return "engineering";
  if (type === "CUSTOMER_RISK_REVIEW") return "customer-success";
  if (type === "SUPPORT_ESCALATION_REVIEW") return "support";
  return "founder";
}

function roleFilters(role: RoleView): RoleFilterSet {
  const common: Record<RoleView, RoleFilterSet> = {
    founder: {
      title: "Founder command view",
      priorities: ["company health", "top risks", "unresolved promises", "pending approvals"],
      alertTypes: ["PROMISE", "HIGH_VALUE", "BLOCKED", "DECISION"],
      riskTypes: ["customer", "project", "promise"],
      actionTypes: ["DRAFT", "ESCALATE", "CREATE", "LINK", "ASSIGN"],
      nodeTypes: ["Customer", "Project", "Promise", "Decision"] as GraphNode["type"][],
    },
    product: {
      title: "Product operating view",
      priorities: ["customer pain", "feature requests", "roadmap evidence", "product decisions"],
      alertTypes: ["ROADMAP", "REPEATED", "DECISION"],
      riskTypes: ["support", "promise"],
      actionTypes: ["SPEC", "REPORT", "CREATE"],
      nodeTypes: ["FeatureRequest", "Decision", "Customer", "Document"] as GraphNode["type"][],
    },
    engineering: {
      title: "Engineering operating view",
      priorities: ["blocked work", "bugs", "customer-linked issues", "stale tasks"],
      alertTypes: ["BLOCKED", "STALE", "REPEATED", "DISCONNECTED"],
      riskTypes: ["project", "delivery", "support"],
      actionTypes: ["ENGINEERING", "JIRA", "ASSIGN", "SLACK"],
      nodeTypes: ["Project", "Issue", "Bug", "Task", "CodeChange"] as GraphNode["type"][],
    },
    "customer-success": {
      title: "Customer success operating view",
      priorities: [
        "high-risk customers",
        "unresolved issues",
        "promised follow-ups",
        "draft emails",
      ],
      alertTypes: ["HIGH_VALUE", "PROMISE"],
      riskTypes: ["customer", "promise"],
      actionTypes: ["EMAIL", "ESCALATE", "LINK"],
      nodeTypes: ["Customer", "Promise", "FollowUp", "Bug"] as GraphNode["type"][],
    },
    support: {
      title: "Support operating view",
      priorities: ["repeated issues", "ticket clusters", "bug candidates", "escalations"],
      alertTypes: ["REPEATED", "HIGH_VALUE"],
      riskTypes: ["support", "customer"],
      actionTypes: ["JIRA", "ENGINEERING", "ESCALATE"],
      nodeTypes: ["Bug", "Issue", "Customer", "FeatureRequest"] as GraphNode["type"][],
    },
    sales: {
      title: "Sales operating view",
      priorities: ["customer promises", "deal-impacting product gaps", "follow-up tasks"],
      alertTypes: ["PROMISE", "ROADMAP", "HIGH_VALUE"],
      riskTypes: ["customer", "promise"],
      actionTypes: ["EMAIL", "LINEAR", "LINK"],
      nodeTypes: ["Customer", "Promise", "FeatureRequest", "FollowUp"] as GraphNode["type"][],
    },
  };
  return common[role];
}

function agentTaskWorkflow(task: AgentTask): WorkflowType {
  const map: Record<AgentTask, WorkflowType> = {
    prepare_weekly_company_update: "WEEKLY_LEADERSHIP_REVIEW",
    find_customer_risks: "CUSTOMER_RISK_REVIEW",
    prepare_product_planning_brief: "PRODUCT_PLANNING",
    summarize_sprint_blockers: "SPRINT_PLANNING",
    turn_customer_feedback_into_roadmap_candidates: "ROADMAP_EVIDENCE_REVIEW",
    investigate_project_delay: "SPRINT_PLANNING",
    prepare_customer_account_brief: "CUSTOMER_RISK_REVIEW",
    propose_actions_for_unresolved_alerts: "WEEKLY_LEADERSHIP_REVIEW",
  };
  return map[task];
}

function workflowEvidenceCitation(evidence: OperatingWorkflowEvidence): ArtifactCitation {
  return {
    artifactId: evidence.sourceArtifactId,
    title: "Workflow evidence",
    sourceType: "MEETING_TRANSCRIPT",
    url: `/workflows/runs/${evidence.runId}`,
    quote: evidence.quote,
    confidence: evidence.confidence >= 0.82 ? "high" : "medium",
  };
}

function actionEvidenceCitation(
  action: ProposedAction,
  evidence: ProposedAction["evidence"][number],
): ArtifactCitation {
  return {
    artifactId: evidence.sourceArtifactId,
    title: `${action.type}: ${action.title}`,
    sourceType: "MEETING_TRANSCRIPT",
    url: `/actions/${action.id}`,
    quote: evidence.quote,
    confidence: evidence.confidence >= 0.82 ? "high" : "medium",
  };
}

function alertEvidenceCitation(
  alert: IntelligenceAlert,
  evidence: IntelligenceAlert["evidence"][number],
): ArtifactCitation {
  return {
    artifactId: evidence.sourceArtifactId,
    title: `${alert.type}: ${alert.title}`,
    sourceType: "MEETING_TRANSCRIPT",
    url: `/alerts/${alert.id}`,
    quote: evidence.quote,
    confidence: evidence.confidence >= 0.82 ? "high" : "medium",
  };
}

function insufficientOperatingAnswer(answer: string): MemoryQueryResult {
  return {
    question: "operating task",
    answer,
    citations: [],
    provider: "operating-system",
    model: "deterministic-command-center-v1",
    confidence: "insufficient",
    evidenceLabel: "Insufficient evidence.",
    retrievedEvidence: [],
    createdAt: new Date().toISOString(),
  };
}

function buildDemoNarrative(
  artifactCount: number,
  nodeCount: number,
  alertCount: number,
  actionCount: number,
): DemoNarrative {
  return {
    captured: `${artifactCount} demo artifacts were captured from Slack, GitHub, Linear/Jira, Notion, and meeting transcripts.`,
    memory: "Artifacts were normalized, chunked, embedded, and made queryable with citations.",
    graph: `${nodeCount} operational graph nodes connect customers, requests, promises, work, and code changes.`,
    detected: `${alertCount} evidence-backed operating gaps were detected across promises, blockers, roadmap evidence, and customer risk.`,
    proposed: `${actionCount} approval-gated actions were proposed. None execute without human approval.`,
    audited:
      "Ingestion, graph extraction, intelligence, workflow, action, approval, and execution events were written to the audit trail.",
  };
}

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
