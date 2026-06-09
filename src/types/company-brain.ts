export type ID = string;

export type UserRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export type SourceType = "GITHUB" | "SLACK" | "LINEAR" | "JIRA" | "NOTION" | "MEETING_TRANSCRIPT";

export type SourceProvider =
  | SourceType
  | "DOC_UPLOAD"
  | "TRANSCRIPT_UPLOAD"
  | "SUPPORT_SYSTEM"
  | "MOCK";

export type SourceConnectionStatus = "ACTIVE" | "PAUSED" | "ERROR" | "DISCONNECTED";

export type ArtifactKind =
  | "ISSUE"
  | "PULL_REQUEST"
  | "COMMIT"
  | "MESSAGE"
  | "DOCUMENT"
  | "MEETING_TRANSCRIPT"
  | "TICKET"
  | "CUSTOMER_INTERACTION"
  | "REPORT";

export type PermissionScope =
  | "memory:read"
  | "sources:read"
  | "sources:write"
  | "reports:read"
  | "graph:read"
  | "actions:propose"
  | "actions:edit"
  | "actions:approve"
  | "actions:execute"
  | "actions:read"
  | "agents:read"
  | "agents:execute";

export type AuthenticatedUser = {
  id: ID;
  organizationId: ID;
  email: string;
  name?: string;
  role: UserRole;
  scopes: PermissionScope[];
  authProvider?: "demo" | "trusted-header" | "environment";
  isDemoUser?: boolean;
};

export type SourceArtifact = {
  id: ID;
  organizationId: ID;
  sourceConnectionId?: ID;
  sourceType: SourceType;
  title: string;
  body: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  url: string;
  externalId: string;
  kind: ArtifactKind;
  metadata: Record<string, unknown>;
  permissions: ArtifactPermissions;
  ingestionStatus: IngestionStatus;
  confidence: EvidenceConfidence;
  syncedAt?: string;
};

export type ArtifactPermissions = {
  visibility: "organization" | "restricted";
  allowedRoles: UserRole[];
  allowedUserIds: ID[];
};

export type IngestionStatus = "pending" | "ingested" | "failed";

export type EvidenceConfidence = "high" | "medium" | "low" | "insufficient";

export type MemoryChunk = {
  id: ID;
  organizationId: ID;
  artifactId: ID;
  sequence: number;
  content: string;
  tokenCount: number;
  startOffset: number;
  endOffset: number;
  metadata: Record<string, unknown>;
};

export type StoredEmbedding = {
  id: ID;
  organizationId: ID;
  chunkId: ID;
  provider: string;
  model: string;
  dimensions: number;
  vector: number[];
  createdAt: string;
};

export type ArtifactCitation = {
  artifactId: ID;
  chunkId?: ID;
  title: string;
  sourceType: SourceType;
  url: string;
  quote: string;
  confidence: EvidenceConfidence;
};

export type AiAnswer = {
  answer: string;
  citations: ArtifactCitation[];
  provider: string;
  model: string;
  confidence: EvidenceConfidence;
  evidenceLabel: string;
};

export type IntegrationSyncResult = {
  connectionId: ID;
  artifacts: SourceArtifact[];
  nextCursor?: string;
  fetchedAt: string;
};

export type JobName = "source.sync" | "artifact.embed" | "report.weekly" | "agent.execute";

export type JobPayload = Record<string, string | number | boolean | null>;

export type QueuedJob = {
  id: ID;
  name: JobName;
  payload: JobPayload;
  status: "queued" | "running" | "completed" | "failed";
  createdAt: string;
};

export type SourceConnectionView = {
  id: ID;
  organizationId: ID;
  sourceType: SourceType;
  displayName: string;
  status: SourceConnectionStatus;
  lastSyncedAt?: string;
  artifactCount: number;
  metadata: Record<string, unknown>;
  integrationMode?: "demo" | "real-ready" | "real";
  lastError?: string;
};

export type QueryEvidence = {
  chunk: MemoryChunk;
  artifact: SourceArtifact;
  score: number;
};

export type QuerySourceScope =
  | "all"
  | "all_real"
  | "github_slack"
  | "current_repo"
  | "real_github"
  | "real_slack"
  | "demo";

export type MemoryQueryResult = AiAnswer & {
  question: string;
  retrievedEvidence: QueryEvidence[];
  sourceScope?: QuerySourceScope;
  sourceScopeLabel?: string;
  relatedAlerts?: IntelligenceAlert[];
  relatedRisks?: RiskScore[];
  relatedActions?: ProposedAction[];
  relatedGraphNodes?: GraphNode[];
  createdAt: string;
};

export type GraphNodeType =
  | "Person"
  | "Team"
  | "Customer"
  | "Project"
  | "Decision"
  | "Task"
  | "Issue"
  | "FeatureRequest"
  | "Bug"
  | "Meeting"
  | "Document"
  | "CodeChange"
  | "Promise"
  | "Risk"
  | "FollowUp";

export type GraphEdgeType =
  | "PERSON_MENTIONED_IN_ARTIFACT"
  | "CUSTOMER_REQUESTED_FEATURE"
  | "MEETING_CREATED_DECISION"
  | "DECISION_CREATED_TASK"
  | "TASK_LINKED_TO_ISSUE"
  | "ISSUE_LINKED_TO_CODE_CHANGE"
  | "BUG_REPORTED_BY_CUSTOMER"
  | "PROMISE_MADE_TO_CUSTOMER"
  | "PROMISE_LINKED_TO_TASK"
  | "PROJECT_BLOCKED_BY_ISSUE"
  | "FEATURE_REQUEST_LINKED_TO_REVENUE"
  | "FOLLOWUP_REQUIRED_FOR_CUSTOMER";

export type CorrectionStatus = "confirmed" | "dismissed" | "needs_review";

export type GraphNode = {
  id: ID;
  organizationId: ID;
  type: GraphNodeType;
  key: string;
  name: string;
  sourceArtifactId: ID;
  evidenceQuote: string;
  confidence: number;
  correctionStatus: CorrectionStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type GraphEdge = {
  id: ID;
  organizationId: ID;
  type: GraphEdgeType;
  sourceNodeId: ID;
  targetNodeId: ID;
  sourceArtifactId: ID;
  evidenceQuote: string;
  confidence: number;
  correctionStatus: CorrectionStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type GraphEvidence = {
  id: ID;
  organizationId: ID;
  sourceArtifactId: ID;
  nodeId?: ID;
  edgeId?: ID;
  quote: string;
  confidence: number;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type GraphSnapshot = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  evidence: GraphEvidence[];
};

export type GraphStats = {
  nodeCount: number;
  edgeCount: number;
  topEntityTypes: Array<{ type: GraphNodeType; count: number }>;
  lowConfidenceEdges: GraphEdge[];
};

export type GraphChainStep = {
  node: GraphNode;
  outgoingEdge?: GraphEdge;
  evidence?: GraphEvidence;
};

export type AlertType =
  | "CUSTOMER_PROMISE_WITHOUT_TASK"
  | "REPEATED_CUSTOMER_ISSUE_WITHOUT_BUG"
  | "ROADMAP_ITEM_WITHOUT_CUSTOMER_EVIDENCE"
  | "BLOCKED_PROJECT_WITHOUT_OWNER_FOLLOWUP"
  | "DECISION_WITHOUT_NEXT_ACTION"
  | "STALE_HIGH_IMPORTANCE_TASK"
  | "HIGH_VALUE_CUSTOMER_UNRESOLVED_ISSUE"
  | "ENGINEERING_WORK_DISCONNECTED_FROM_CUSTOMER_VALUE";

export type AlertSeverity = "low" | "medium" | "high" | "critical";

export type AlertStatus = "open" | "acknowledged" | "resolved" | "dismissed";

export type FeedbackSignal = {
  useful?: boolean;
  correct?: boolean;
  actionTaken?: boolean;
  resolved?: boolean;
  note?: string;
};

export type IntelligenceEvidence = {
  id: ID;
  sourceArtifactId: ID;
  graphNodeId?: ID;
  graphEdgeId?: ID;
  quote: string;
  confidence: number;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type OperatingReport = {
  id: ID;
  organizationId: ID;
  title: string;
  weekStart: string;
  weekEnd: string;
  summary: string;
  status: "draft" | "published";
  generatedById?: ID;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  sections: OperatingReportSection[];
};

export type OperatingReportSection = {
  id: ID;
  reportId: ID;
  title: string;
  summary: string;
  sortOrder: number;
  confidence: EvidenceConfidence;
  metadata: Record<string, unknown>;
  createdAt: string;
  evidence: IntelligenceEvidence[];
};

export type IntelligenceAlert = {
  id: ID;
  organizationId: ID;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  explanation: string;
  suggestedAction: string;
  status: AlertStatus;
  confidence: number;
  dedupeKey: string;
  relatedGraphNodeIds: ID[];
  relatedArtifactIds: ID[];
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  evidence: IntelligenceEvidence[];
  feedback: AlertFeedback[];
};

export type AlertFeedback = {
  id: ID;
  alertId: ID;
  organizationId: ID;
  userId?: ID;
  useful?: boolean;
  correct?: boolean;
  actionTaken?: boolean;
  resolved?: boolean;
  note: string;
  createdAt: string;
};

export type RiskType = "customer" | "project" | "delivery" | "support" | "promise";

export type RiskLevel = "low" | "medium" | "high" | "critical";

export type RiskEvidence = {
  sourceArtifactId: ID;
  graphNodeId?: ID;
  graphEdgeId?: ID;
  quote: string;
  confidence: number;
};

export type RiskScore = {
  id: ID;
  organizationId: ID;
  type: RiskType;
  subjectType: string;
  subjectId: ID;
  subjectName: string;
  score: number;
  level: RiskLevel;
  reason: string;
  confidence: number;
  recommendedAction: string;
  relatedGraphNodeIds: ID[];
  relatedArtifactIds: ID[];
  evidence: RiskEvidence[];
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type IntelligenceDashboard = {
  activeAlerts: IntelligenceAlert[];
  highestRisks: RiskScore[];
  latestReport?: OperatingReport;
  pendingActions?: ProposedAction[];
  recommendedNextActions: string[];
};

export type ActionType =
  | "CREATE_LINEAR_ISSUE"
  | "CREATE_JIRA_ISSUE"
  | "DRAFT_SLACK_MESSAGE"
  | "DRAFT_CUSTOMER_EMAIL"
  | "CREATE_NOTION_DOC"
  | "UPDATE_NOTION_DOC"
  | "GENERATE_PRODUCT_SPEC"
  | "GENERATE_WEEKLY_UPDATE"
  | "CREATE_ENGINEERING_TASK"
  | "LINK_PROMISE_TO_TASK"
  | "ESCALATE_BLOCKED_PROJECT"
  | "ASSIGN_OWNER"
  | "ADD_REPORT_RECOMMENDATION";

export type ActionStatus =
  | "proposed"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "executing"
  | "executed"
  | "failed"
  | "cancelled";

export type ActionApprovalDecision = "approved" | "rejected";

export type ActionExecutionStatus = "success" | "failed";

export type ProposedActionEvidence = {
  id: ID;
  actionId: ID;
  sourceArtifactId: ID;
  graphNodeId?: ID;
  graphEdgeId?: ID;
  quote: string;
  confidence: number;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type ActionApproval = {
  id: ID;
  actionId: ID;
  organizationId: ID;
  userId?: ID;
  decision: ActionApprovalDecision;
  reason: string;
  payloadSnapshot: Record<string, unknown>;
  createdAt: string;
};

export type ActionExecution = {
  id: ID;
  actionId: ID;
  organizationId: ID;
  status: ActionExecutionStatus;
  adapter: string;
  requestPayload: Record<string, unknown>;
  result: Record<string, unknown>;
  errorDetails: string;
  createdAt: string;
};

export type ProposedAction = {
  id: ID;
  organizationId: ID;
  type: ActionType;
  title: string;
  description: string;
  targetIntegration: string;
  inputPayload: Record<string, unknown>;
  previewOutput: string;
  status: ActionStatus;
  requiredPermissions: PermissionScope[];
  relatedAlertId?: ID;
  relatedRiskScoreId?: ID;
  relatedReportId?: ID;
  relatedGraphNodeIds: ID[];
  relatedArtifactIds: ID[];
  evidence: ProposedActionEvidence[];
  confidence: number;
  dedupeKey: string;
  createdById?: ID;
  approvedById?: ID;
  executedAt?: string;
  auditMetadata: Record<string, unknown>;
  rejectionReason: string;
  errorDetails: string;
  approvals: ActionApproval[];
  executions: ActionExecution[];
  createdAt: string;
  updatedAt: string;
};

export type ActionTemplate = {
  id: ID;
  organizationId: ID;
  actionType: ActionType;
  targetIntegration: string;
  title: string;
  description: string;
  defaultPayload: Record<string, unknown>;
  requiredPermissions: PermissionScope[];
  createdAt: string;
  updatedAt: string;
};

export type WorkflowType =
  | "WEEKLY_LEADERSHIP_REVIEW"
  | "PRODUCT_PLANNING"
  | "SPRINT_PLANNING"
  | "CUSTOMER_RISK_REVIEW"
  | "SUPPORT_ESCALATION_REVIEW"
  | "ROADMAP_EVIDENCE_REVIEW"
  | "POSTMORTEM_GENERATION"
  | "INVESTOR_UPDATE_PREP";

export type WorkflowRunStatus = "generated" | "reviewed" | "archived";

export type OperatingWorkflow = {
  id: ID;
  organizationId: ID;
  type: WorkflowType;
  title: string;
  description: string;
  cadence: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type OperatingWorkflowEvidence = {
  id: ID;
  runId: ID;
  stepId?: ID;
  sourceArtifactId: ID;
  graphNodeId?: ID;
  graphEdgeId?: ID;
  quote: string;
  confidence: number;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type OperatingWorkflowStep = {
  id: ID;
  runId: ID;
  title: string;
  summary: string;
  sortOrder: number;
  status: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  evidence: OperatingWorkflowEvidence[];
};

export type WorkflowRunAction = {
  id: ID;
  runId: ID;
  actionId: ID;
  createdAt: string;
  action?: ProposedAction;
};

export type OperatingWorkflowRun = {
  id: ID;
  organizationId: ID;
  workflowId?: ID;
  type: WorkflowType;
  title: string;
  brief: string;
  status: WorkflowRunStatus;
  createdById?: ID;
  relatedAlertIds: ID[];
  relatedRiskScoreIds: ID[];
  relatedActionIds: ID[];
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  steps: OperatingWorkflowStep[];
  evidence: OperatingWorkflowEvidence[];
  actions: WorkflowRunAction[];
};

export type CommandCenterSummary = {
  health: {
    score: number;
    label: "healthy" | "watch" | "at_risk" | "critical";
    summary: string;
  };
  activeAlerts: IntelligenceAlert[];
  highestRisks: RiskScore[];
  pendingActions: ProposedAction[];
  latestReport?: OperatingReport;
  recentDecisions: GraphNode[];
  blockedProjects: GraphNode[];
  unresolvedPromises: GraphNode[];
  repeatedCustomerIssues: GraphNode[];
  recommendedNextActions: ProposedAction[];
  recentExecutedActions: ProposedAction[];
  activity: AuditEventView[];
  demoNarrative?: DemoNarrative;
};

export type RoleView =
  | "founder"
  | "product"
  | "engineering"
  | "customer-success"
  | "support"
  | "sales";

export type RoleOperatingView = {
  role: RoleView;
  title: string;
  priorities: string[];
  alerts: IntelligenceAlert[];
  risks: RiskScore[];
  actions: ProposedAction[];
  graphNodes: GraphNode[];
  report?: OperatingReport;
};

export type AgentTask =
  | "prepare_weekly_company_update"
  | "find_customer_risks"
  | "prepare_product_planning_brief"
  | "summarize_sprint_blockers"
  | "turn_customer_feedback_into_roadmap_candidates"
  | "investigate_project_delay"
  | "prepare_customer_account_brief"
  | "propose_actions_for_unresolved_alerts";

export type AuditEventView = {
  id: ID;
  organizationId: ID;
  actorUserId?: ID;
  action: string;
  subjectType: string;
  subjectId?: ID;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type DemoNarrative = {
  captured: string;
  memory: string;
  graph: string;
  detected: string;
  proposed: string;
  audited: string;
};
