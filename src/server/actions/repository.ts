import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import type {
  ActionApproval,
  ActionApprovalDecision,
  ActionExecution,
  ActionExecutionStatus,
  ActionStatus,
  PermissionScope,
  ProposedAction,
  ProposedActionEvidence,
} from "@/types/company-brain";
import { prisma } from "@/server/db/prisma";

export type ProposedActionDraft = Omit<
  ProposedAction,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "evidence"
  | "approvals"
  | "executions"
  | "approvedById"
  | "executedAt"
  | "rejectionReason"
  | "errorDetails"
> & {
  evidence: Array<Omit<ProposedActionEvidence, "id" | "actionId" | "createdAt">>;
};

export interface ActionRepository {
  upsertProposedActions(actions: ProposedActionDraft[]): Promise<ProposedAction[]>;
  listActions(organizationId: string): Promise<ProposedAction[]>;
  getAction(organizationId: string, actionId: string): Promise<ProposedAction | undefined>;
  updatePayload(
    organizationId: string,
    actionId: string,
    payload: Record<string, unknown>,
    previewOutput: string,
  ): Promise<ProposedAction | undefined>;
  updateStatus(params: {
    organizationId: string;
    actionId: string;
    status: ActionStatus;
    approvedById?: string;
    executedAt?: string;
    rejectionReason?: string;
    errorDetails?: string;
  }): Promise<ProposedAction | undefined>;
  addApproval(params: {
    organizationId: string;
    actionId: string;
    userId?: string;
    decision: ActionApprovalDecision;
    reason?: string;
    payloadSnapshot: Record<string, unknown>;
  }): Promise<ActionApproval>;
  addExecution(params: {
    organizationId: string;
    actionId: string;
    status: ActionExecutionStatus;
    adapter: string;
    requestPayload: Record<string, unknown>;
    result: Record<string, unknown>;
    errorDetails?: string;
  }): Promise<ActionExecution>;
  reset(organizationId: string): Promise<void>;
}

type ActionState = {
  actions: ProposedAction[];
};

class FileActionRepository implements ActionRepository {
  constructor(private readonly filePath: string) {}

  async upsertProposedActions(actions: ProposedActionDraft[]): Promise<ProposedAction[]> {
    const state = await this.read();
    const now = new Date().toISOString();
    const stored: ProposedAction[] = [];

    for (const draft of actions) {
      const existing = state.actions.find(
        (action) =>
          action.organizationId === draft.organizationId && action.dedupeKey === draft.dedupeKey,
      );
      const actionId = existing?.id ?? actionIdFor("action", draft.organizationId, draft.dedupeKey);
      const action: ProposedAction = {
        ...draft,
        id: actionId,
        approvedById: existing?.approvedById,
        executedAt: existing?.executedAt,
        rejectionReason: existing?.rejectionReason ?? "",
        errorDetails: existing?.errorDetails ?? "",
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        evidence: draft.evidence.map((evidence) => ({
          ...evidence,
          id: actionIdFor("action-evidence", actionId, evidence.sourceArtifactId, evidence.quote),
          actionId,
          createdAt: existing?.createdAt ?? now,
        })),
        approvals: existing?.approvals ?? [],
        executions: existing?.executions ?? [],
        status: preserveTerminalStatus(existing, draft.status),
      };

      state.actions = state.actions.filter((item) => item.id !== action.id);
      state.actions.push(action);
      stored.push(action);
    }

    await this.write(state);
    return stored;
  }

  async listActions(organizationId: string): Promise<ProposedAction[]> {
    const state = await this.read();
    return state.actions
      .filter((action) => action.organizationId === organizationId)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  async getAction(organizationId: string, actionId: string): Promise<ProposedAction | undefined> {
    return (await this.listActions(organizationId)).find((action) => action.id === actionId);
  }

  async updatePayload(
    organizationId: string,
    actionId: string,
    payload: Record<string, unknown>,
    previewOutput: string,
  ): Promise<ProposedAction | undefined> {
    const state = await this.read();
    const action = state.actions.find(
      (item) => item.organizationId === organizationId && item.id === actionId,
    );

    if (!action) {
      return undefined;
    }

    action.inputPayload = payload;
    action.previewOutput = previewOutput;
    action.updatedAt = new Date().toISOString();
    await this.write(state);
    return action;
  }

  async updateStatus(params: {
    organizationId: string;
    actionId: string;
    status: ActionStatus;
    approvedById?: string;
    executedAt?: string;
    rejectionReason?: string;
    errorDetails?: string;
  }): Promise<ProposedAction | undefined> {
    const state = await this.read();
    const action = state.actions.find(
      (item) => item.organizationId === params.organizationId && item.id === params.actionId,
    );

    if (!action) {
      return undefined;
    }

    action.status = params.status;
    action.approvedById = params.approvedById ?? action.approvedById;
    action.executedAt = params.executedAt ?? action.executedAt;
    action.rejectionReason = params.rejectionReason ?? action.rejectionReason;
    action.errorDetails = params.errorDetails ?? action.errorDetails;
    action.updatedAt = new Date().toISOString();
    await this.write(state);
    return action;
  }

  async addApproval(params: {
    organizationId: string;
    actionId: string;
    userId?: string;
    decision: ActionApprovalDecision;
    reason?: string;
    payloadSnapshot: Record<string, unknown>;
  }): Promise<ActionApproval> {
    const state = await this.read();
    const action = state.actions.find(
      (item) => item.organizationId === params.organizationId && item.id === params.actionId,
    );

    if (!action) {
      throw new Error(`Action not found: ${params.actionId}`);
    }

    const approval: ActionApproval = {
      id: actionIdFor("approval", params.actionId, params.decision, Date.now().toString()),
      actionId: params.actionId,
      organizationId: params.organizationId,
      userId: params.userId,
      decision: params.decision,
      reason: params.reason ?? "",
      payloadSnapshot: params.payloadSnapshot,
      createdAt: new Date().toISOString(),
    };
    action.approvals.push(approval);
    action.updatedAt = new Date().toISOString();
    await this.write(state);
    return approval;
  }

  async addExecution(params: {
    organizationId: string;
    actionId: string;
    status: ActionExecutionStatus;
    adapter: string;
    requestPayload: Record<string, unknown>;
    result: Record<string, unknown>;
    errorDetails?: string;
  }): Promise<ActionExecution> {
    const state = await this.read();
    const action = state.actions.find(
      (item) => item.organizationId === params.organizationId && item.id === params.actionId,
    );

    if (!action) {
      throw new Error(`Action not found: ${params.actionId}`);
    }

    const execution: ActionExecution = {
      id: actionIdFor("execution", params.actionId, Date.now().toString()),
      actionId: params.actionId,
      organizationId: params.organizationId,
      status: params.status,
      adapter: params.adapter,
      requestPayload: params.requestPayload,
      result: params.result,
      errorDetails: params.errorDetails ?? "",
      createdAt: new Date().toISOString(),
    };
    action.executions.push(execution);
    action.updatedAt = new Date().toISOString();
    await this.write(state);
    return execution;
  }

  async reset(organizationId: string): Promise<void> {
    const state = await this.read();
    state.actions = state.actions.filter((action) => action.organizationId !== organizationId);
    await this.write(state);
  }

  private async read(): Promise<ActionState> {
    if (!fs.existsSync(this.filePath)) {
      return { actions: [] };
    }

    return JSON.parse(await fs.promises.readFile(this.filePath, "utf8")) as ActionState;
  }

  private async write(state: ActionState): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.promises.writeFile(this.filePath, JSON.stringify(state, null, 2));
  }
}

class PrismaActionRepository implements ActionRepository {
  async upsertProposedActions(actions: ProposedActionDraft[]): Promise<ProposedAction[]> {
    const stored: ProposedAction[] = [];

    for (const draft of actions) {
      const existing = await prisma.proposedAction.findUnique({
        where: {
          organizationId_dedupeKey: {
            organizationId: draft.organizationId,
            dedupeKey: draft.dedupeKey,
          },
        },
        include: actionInclude,
      });
      const action = await prisma.proposedAction.upsert({
        where: {
          organizationId_dedupeKey: {
            organizationId: draft.organizationId,
            dedupeKey: draft.dedupeKey,
          },
        },
        update: {
          title: draft.title,
          description: draft.description,
          targetIntegration: draft.targetIntegration,
          inputPayload: draft.inputPayload as Prisma.InputJsonValue,
          previewOutput: draft.previewOutput,
          status: preserveTerminalStatus(existing ? mapAction(existing) : undefined, draft.status),
          requiredPermissions: draft.requiredPermissions,
          relatedAlertId: draft.relatedAlertId,
          relatedRiskScoreId: draft.relatedRiskScoreId,
          relatedReportId: draft.relatedReportId,
          relatedGraphNodeIds: draft.relatedGraphNodeIds,
          relatedArtifactIds: draft.relatedArtifactIds,
          confidence: draft.confidence,
          auditMetadata: draft.auditMetadata as Prisma.InputJsonValue,
          evidence: {
            deleteMany: {},
            create: draft.evidence.map((evidence) => ({
              sourceArtifactId: evidence.sourceArtifactId,
              graphNodeId: evidence.graphNodeId,
              graphEdgeId: evidence.graphEdgeId,
              quote: evidence.quote,
              confidence: evidence.confidence,
              metadata: evidence.metadata as Prisma.InputJsonValue,
            })),
          },
        },
        create: {
          organizationId: draft.organizationId,
          type: draft.type,
          title: draft.title,
          description: draft.description,
          targetIntegration: draft.targetIntegration,
          inputPayload: draft.inputPayload as Prisma.InputJsonValue,
          previewOutput: draft.previewOutput,
          status: draft.status,
          requiredPermissions: draft.requiredPermissions,
          relatedAlertId: draft.relatedAlertId,
          relatedRiskScoreId: draft.relatedRiskScoreId,
          relatedReportId: draft.relatedReportId,
          relatedGraphNodeIds: draft.relatedGraphNodeIds,
          relatedArtifactIds: draft.relatedArtifactIds,
          confidence: draft.confidence,
          dedupeKey: draft.dedupeKey,
          createdById: draft.createdById,
          auditMetadata: draft.auditMetadata as Prisma.InputJsonValue,
          evidence: {
            create: draft.evidence.map((evidence) => ({
              sourceArtifactId: evidence.sourceArtifactId,
              graphNodeId: evidence.graphNodeId,
              graphEdgeId: evidence.graphEdgeId,
              quote: evidence.quote,
              confidence: evidence.confidence,
              metadata: evidence.metadata as Prisma.InputJsonValue,
            })),
          },
        },
        include: actionInclude,
      });

      stored.push(mapAction(action));
    }

    return stored;
  }

  async listActions(organizationId: string): Promise<ProposedAction[]> {
    const actions = await prisma.proposedAction.findMany({
      where: { organizationId },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: actionInclude,
    });

    return actions.map(mapAction);
  }

  async getAction(organizationId: string, actionId: string): Promise<ProposedAction | undefined> {
    const action = await prisma.proposedAction.findFirst({
      where: { id: actionId, organizationId },
      include: actionInclude,
    });

    return action ? mapAction(action) : undefined;
  }

  async updatePayload(
    organizationId: string,
    actionId: string,
    payload: Record<string, unknown>,
    previewOutput: string,
  ): Promise<ProposedAction | undefined> {
    const action = await prisma.proposedAction.update({
      where: { id: actionId },
      data: {
        inputPayload: payload as Prisma.InputJsonValue,
        previewOutput,
      },
      include: actionInclude,
    });

    return action.organizationId === organizationId ? mapAction(action) : undefined;
  }

  async updateStatus(params: {
    organizationId: string;
    actionId: string;
    status: ActionStatus;
    approvedById?: string;
    executedAt?: string;
    rejectionReason?: string;
    errorDetails?: string;
  }): Promise<ProposedAction | undefined> {
    const action = await prisma.proposedAction.update({
      where: { id: params.actionId },
      data: {
        status: params.status,
        approvedById: params.approvedById,
        executedAt: params.executedAt ? new Date(params.executedAt) : undefined,
        rejectionReason: params.rejectionReason,
        errorDetails: params.errorDetails,
      },
      include: actionInclude,
    });

    return action.organizationId === params.organizationId ? mapAction(action) : undefined;
  }

  async addApproval(params: {
    organizationId: string;
    actionId: string;
    userId?: string;
    decision: ActionApprovalDecision;
    reason?: string;
    payloadSnapshot: Record<string, unknown>;
  }): Promise<ActionApproval> {
    const approval = await prisma.actionApproval.create({
      data: {
        actionId: params.actionId,
        organizationId: params.organizationId,
        userId: params.userId,
        decision: params.decision,
        reason: params.reason ?? "",
        payloadSnapshot: params.payloadSnapshot as Prisma.InputJsonValue,
      },
    });

    return mapApproval(approval);
  }

  async addExecution(params: {
    organizationId: string;
    actionId: string;
    status: ActionExecutionStatus;
    adapter: string;
    requestPayload: Record<string, unknown>;
    result: Record<string, unknown>;
    errorDetails?: string;
  }): Promise<ActionExecution> {
    const execution = await prisma.actionExecution.create({
      data: {
        actionId: params.actionId,
        organizationId: params.organizationId,
        status: params.status,
        adapter: params.adapter,
        requestPayload: params.requestPayload as Prisma.InputJsonValue,
        result: params.result as Prisma.InputJsonValue,
        errorDetails: params.errorDetails ?? "",
      },
    });

    return mapExecution(execution);
  }

  async reset(organizationId: string): Promise<void> {
    await prisma.actionExecution.deleteMany({ where: { organizationId } });
    await prisma.actionApproval.deleteMany({ where: { organizationId } });
    await prisma.proposedActionEvidence.deleteMany({
      where: { action: { organizationId } },
    });
    await prisma.proposedAction.deleteMany({ where: { organizationId } });
  }
}

const actionInclude = {
  evidence: true,
  approvals: {
    orderBy: { createdAt: "desc" as const },
  },
  executions: {
    orderBy: { createdAt: "desc" as const },
  },
};

const globalForActions = globalThis as unknown as {
  companyBrainActionRepository?: ActionRepository;
};

export function createFileActionRepository(filePath: string): ActionRepository {
  return new FileActionRepository(filePath);
}

export function setActionRepository(repository: ActionRepository): void {
  globalForActions.companyBrainActionRepository = repository;
}

export function getActionRepository(): ActionRepository {
  if (!globalForActions.companyBrainActionRepository) {
    const repositoryMode = process.env.MEMORY_REPOSITORY ?? "prisma";
    globalForActions.companyBrainActionRepository =
      repositoryMode === "file"
        ? new FileActionRepository(
            process.env.ACTIONS_FILE_PATH ?? path.join(process.cwd(), ".data", "actions.json"),
          )
        : new PrismaActionRepository();
  }

  return globalForActions.companyBrainActionRepository;
}

export function actionIdFor(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join(":")).digest("hex").slice(0, 24);
}

function preserveTerminalStatus(existing: ProposedAction | undefined, next: ActionStatus) {
  return existing && ["rejected", "executed", "cancelled"].includes(existing.status)
    ? existing.status
    : next;
}

function mapAction(action: Prisma.ProposedActionGetPayload<{ include: typeof actionInclude }>) {
  return {
    id: action.id,
    organizationId: action.organizationId,
    type: action.type,
    title: action.title,
    description: action.description,
    targetIntegration: action.targetIntegration,
    inputPayload: jsonObject(action.inputPayload),
    previewOutput: action.previewOutput,
    status: action.status,
    requiredPermissions: action.requiredPermissions as PermissionScope[],
    relatedAlertId: action.relatedAlertId ?? undefined,
    relatedRiskScoreId: action.relatedRiskScoreId ?? undefined,
    relatedReportId: action.relatedReportId ?? undefined,
    relatedGraphNodeIds: action.relatedGraphNodeIds,
    relatedArtifactIds: action.relatedArtifactIds,
    evidence: action.evidence.map(mapEvidence),
    confidence: action.confidence,
    dedupeKey: action.dedupeKey,
    createdById: action.createdById ?? undefined,
    approvedById: action.approvedById ?? undefined,
    executedAt: action.executedAt?.toISOString(),
    auditMetadata: jsonObject(action.auditMetadata),
    rejectionReason: action.rejectionReason,
    errorDetails: action.errorDetails,
    approvals: action.approvals.map(mapApproval),
    executions: action.executions.map(mapExecution),
    createdAt: action.createdAt.toISOString(),
    updatedAt: action.updatedAt.toISOString(),
  } satisfies ProposedAction;
}

function mapEvidence(evidence: {
  id: string;
  actionId: string;
  sourceArtifactId: string;
  graphNodeId: string | null;
  graphEdgeId: string | null;
  quote: string;
  confidence: number;
  metadata: unknown;
  createdAt: Date;
}): ProposedActionEvidence {
  return {
    id: evidence.id,
    actionId: evidence.actionId,
    sourceArtifactId: evidence.sourceArtifactId,
    graphNodeId: evidence.graphNodeId ?? undefined,
    graphEdgeId: evidence.graphEdgeId ?? undefined,
    quote: evidence.quote,
    confidence: evidence.confidence,
    metadata: jsonObject(evidence.metadata),
    createdAt: evidence.createdAt.toISOString(),
  };
}

function mapApproval(approval: {
  id: string;
  actionId: string;
  organizationId: string;
  userId: string | null;
  decision: ActionApprovalDecision;
  reason: string;
  payloadSnapshot: unknown;
  createdAt: Date;
}): ActionApproval {
  return {
    id: approval.id,
    actionId: approval.actionId,
    organizationId: approval.organizationId,
    userId: approval.userId ?? undefined,
    decision: approval.decision,
    reason: approval.reason,
    payloadSnapshot: jsonObject(approval.payloadSnapshot),
    createdAt: approval.createdAt.toISOString(),
  };
}

function mapExecution(execution: {
  id: string;
  actionId: string;
  organizationId: string;
  status: ActionExecutionStatus;
  adapter: string;
  requestPayload: unknown;
  result: unknown;
  errorDetails: string;
  createdAt: Date;
}): ActionExecution {
  return {
    id: execution.id,
    actionId: execution.actionId,
    organizationId: execution.organizationId,
    status: execution.status,
    adapter: execution.adapter,
    requestPayload: jsonObject(execution.requestPayload),
    result: jsonObject(execution.result),
    errorDetails: execution.errorDetails,
    createdAt: execution.createdAt.toISOString(),
  };
}

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
