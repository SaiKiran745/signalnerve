import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import type {
  OperatingWorkflow,
  OperatingWorkflowEvidence,
  OperatingWorkflowRun,
  OperatingWorkflowStep,
  WorkflowType,
} from "@/types/company-brain";
import { prisma } from "@/server/db/prisma";

export type WorkflowRunDraft = Omit<
  OperatingWorkflowRun,
  "id" | "createdAt" | "updatedAt" | "steps" | "evidence" | "actions"
> & {
  steps: Array<
    Omit<OperatingWorkflowStep, "id" | "runId" | "createdAt" | "evidence"> & {
      evidence: Array<Omit<OperatingWorkflowEvidence, "id" | "runId" | "stepId" | "createdAt">>;
    }
  >;
  actionIds: string[];
};

export interface OperatingRepository {
  upsertWorkflows(workflows: OperatingWorkflow[]): Promise<OperatingWorkflow[]>;
  listWorkflows(organizationId: string): Promise<OperatingWorkflow[]>;
  getWorkflow(organizationId: string, workflowId: string): Promise<OperatingWorkflow | undefined>;
  getWorkflowByType(
    organizationId: string,
    type: WorkflowType,
  ): Promise<OperatingWorkflow | undefined>;
  saveWorkflowRun(run: WorkflowRunDraft): Promise<OperatingWorkflowRun>;
  listWorkflowRuns(organizationId: string): Promise<OperatingWorkflowRun[]>;
  getWorkflowRun(organizationId: string, runId: string): Promise<OperatingWorkflowRun | undefined>;
  reset(organizationId: string): Promise<void>;
}

type OperatingState = {
  workflows: OperatingWorkflow[];
  runs: OperatingWorkflowRun[];
};

class FileOperatingRepository implements OperatingRepository {
  constructor(private readonly filePath: string) {}

  async upsertWorkflows(workflows: OperatingWorkflow[]): Promise<OperatingWorkflow[]> {
    const state = await this.read();

    for (const workflow of workflows) {
      state.workflows = state.workflows.filter(
        (item) => !(item.organizationId === workflow.organizationId && item.type === workflow.type),
      );
      state.workflows.push(workflow);
    }

    await this.write(state);
    return workflows;
  }

  async listWorkflows(organizationId: string): Promise<OperatingWorkflow[]> {
    const state = await this.read();
    return state.workflows.filter((workflow) => workflow.organizationId === organizationId);
  }

  async getWorkflow(
    organizationId: string,
    workflowId: string,
  ): Promise<OperatingWorkflow | undefined> {
    return (await this.listWorkflows(organizationId)).find(
      (workflow) => workflow.id === workflowId,
    );
  }

  async getWorkflowByType(
    organizationId: string,
    type: WorkflowType,
  ): Promise<OperatingWorkflow | undefined> {
    return (await this.listWorkflows(organizationId)).find((workflow) => workflow.type === type);
  }

  async saveWorkflowRun(draft: WorkflowRunDraft): Promise<OperatingWorkflowRun> {
    const state = await this.read();
    const runId = operatingId(
      "workflow-run",
      draft.organizationId,
      draft.type,
      Date.now().toString(),
    );
    const now = new Date().toISOString();
    const run: OperatingWorkflowRun = {
      ...draft,
      id: runId,
      createdAt: now,
      updatedAt: now,
      evidence: [],
      actions: draft.actionIds.map((actionId) => ({
        id: operatingId("workflow-action", runId, actionId),
        runId,
        actionId,
        createdAt: now,
      })),
      steps: draft.steps.map((step, index) => {
        const stepId = operatingId("workflow-step", runId, step.title);
        return {
          ...step,
          id: stepId,
          runId,
          sortOrder: step.sortOrder ?? index,
          createdAt: now,
          evidence: step.evidence.map((evidence) => ({
            ...evidence,
            id: operatingId("workflow-evidence", runId, stepId, evidence.quote),
            runId,
            stepId,
            createdAt: now,
          })),
        };
      }),
    };
    run.evidence = run.steps.flatMap((step) => step.evidence);
    state.runs.unshift(run);
    await this.write(state);
    return run;
  }

  async listWorkflowRuns(organizationId: string): Promise<OperatingWorkflowRun[]> {
    const state = await this.read();
    return state.runs.filter((run) => run.organizationId === organizationId);
  }

  async getWorkflowRun(
    organizationId: string,
    runId: string,
  ): Promise<OperatingWorkflowRun | undefined> {
    return (await this.listWorkflowRuns(organizationId)).find((run) => run.id === runId);
  }

  async reset(organizationId: string): Promise<void> {
    const state = await this.read();
    state.runs = state.runs.filter((run) => run.organizationId !== organizationId);
    state.workflows = state.workflows.filter(
      (workflow) => workflow.organizationId !== organizationId,
    );
    await this.write(state);
  }

  private async read(): Promise<OperatingState> {
    if (!fs.existsSync(this.filePath)) {
      return { workflows: [], runs: [] };
    }

    return JSON.parse(await fs.promises.readFile(this.filePath, "utf8")) as OperatingState;
  }

  private async write(state: OperatingState): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.promises.writeFile(this.filePath, JSON.stringify(state, null, 2));
  }
}

class PrismaOperatingRepository implements OperatingRepository {
  async upsertWorkflows(workflows: OperatingWorkflow[]): Promise<OperatingWorkflow[]> {
    const stored: OperatingWorkflow[] = [];

    for (const workflow of workflows) {
      const item = await prisma.operatingWorkflow.upsert({
        where: {
          organizationId_type: {
            organizationId: workflow.organizationId,
            type: workflow.type,
          },
        },
        update: {
          title: workflow.title,
          description: workflow.description,
          cadence: workflow.cadence,
          metadata: workflow.metadata as Prisma.InputJsonValue,
        },
        create: {
          id: workflow.id,
          organizationId: workflow.organizationId,
          type: workflow.type,
          title: workflow.title,
          description: workflow.description,
          cadence: workflow.cadence,
          metadata: workflow.metadata as Prisma.InputJsonValue,
        },
      });
      stored.push(mapWorkflow(item));
    }

    return stored;
  }

  async listWorkflows(organizationId: string): Promise<OperatingWorkflow[]> {
    const workflows = await prisma.operatingWorkflow.findMany({
      where: { organizationId },
      orderBy: { type: "asc" },
    });
    return workflows.map(mapWorkflow);
  }

  async getWorkflow(
    organizationId: string,
    workflowId: string,
  ): Promise<OperatingWorkflow | undefined> {
    const workflow = await prisma.operatingWorkflow.findFirst({
      where: { id: workflowId, organizationId },
    });
    return workflow ? mapWorkflow(workflow) : undefined;
  }

  async getWorkflowByType(
    organizationId: string,
    type: WorkflowType,
  ): Promise<OperatingWorkflow | undefined> {
    const workflow = await prisma.operatingWorkflow.findUnique({
      where: { organizationId_type: { organizationId, type } },
    });
    return workflow ? mapWorkflow(workflow) : undefined;
  }

  async saveWorkflowRun(draft: WorkflowRunDraft): Promise<OperatingWorkflowRun> {
    const run = await prisma.operatingWorkflowRun.create({
      data: {
        organizationId: draft.organizationId,
        workflowId: draft.workflowId,
        type: draft.type,
        title: draft.title,
        brief: draft.brief,
        status: draft.status,
        createdById: draft.createdById,
        relatedAlertIds: draft.relatedAlertIds,
        relatedRiskScoreIds: draft.relatedRiskScoreIds,
        relatedActionIds: draft.relatedActionIds,
        metadata: draft.metadata as Prisma.InputJsonValue,
        actions: {
          create: draft.actionIds.map((actionId) => ({ actionId })),
        },
        steps: {
          create: draft.steps.map((step) => ({
            title: step.title,
            summary: step.summary,
            sortOrder: step.sortOrder,
            status: step.status,
            metadata: step.metadata as Prisma.InputJsonValue,
          })),
        },
      },
      include: runInclude,
    });

    for (const step of draft.steps) {
      const storedStep = run.steps.find((item) => item.sortOrder === step.sortOrder);

      if (!storedStep) {
        continue;
      }

      await prisma.operatingWorkflowEvidence.createMany({
        data: step.evidence.map((evidence) => ({
          runId: run.id,
          stepId: storedStep.id,
          sourceArtifactId: evidence.sourceArtifactId,
          graphNodeId: evidence.graphNodeId,
          graphEdgeId: evidence.graphEdgeId,
          quote: evidence.quote,
          confidence: evidence.confidence,
          metadata: evidence.metadata as Prisma.InputJsonValue,
        })),
      });
    }

    const hydrated = await prisma.operatingWorkflowRun.findUniqueOrThrow({
      where: { id: run.id },
      include: runInclude,
    });

    return mapRun(hydrated);
  }

  async listWorkflowRuns(organizationId: string): Promise<OperatingWorkflowRun[]> {
    const runs = await prisma.operatingWorkflowRun.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: runInclude,
    });
    return runs.map(mapRun);
  }

  async getWorkflowRun(
    organizationId: string,
    runId: string,
  ): Promise<OperatingWorkflowRun | undefined> {
    const run = await prisma.operatingWorkflowRun.findFirst({
      where: { id: runId, organizationId },
      include: runInclude,
    });
    return run ? mapRun(run) : undefined;
  }

  async reset(organizationId: string): Promise<void> {
    await prisma.workflowRunAction.deleteMany({ where: { run: { organizationId } } });
    await prisma.operatingWorkflowEvidence.deleteMany({ where: { run: { organizationId } } });
    await prisma.operatingWorkflowStep.deleteMany({ where: { run: { organizationId } } });
    await prisma.operatingWorkflowRun.deleteMany({ where: { organizationId } });
    await prisma.operatingWorkflow.deleteMany({ where: { organizationId } });
  }
}

const runInclude = {
  steps: {
    orderBy: { sortOrder: "asc" as const },
    include: { evidence: true },
  },
  evidence: true,
  actions: {
    include: { action: true },
  },
};

const globalForOperating = globalThis as unknown as {
  companyBrainOperatingRepository?: OperatingRepository;
};

export function createFileOperatingRepository(filePath: string): OperatingRepository {
  return new FileOperatingRepository(filePath);
}

export function setOperatingRepository(repository: OperatingRepository): void {
  globalForOperating.companyBrainOperatingRepository = repository;
}

export function getOperatingRepository(): OperatingRepository {
  if (!globalForOperating.companyBrainOperatingRepository) {
    const repositoryMode = process.env.MEMORY_REPOSITORY ?? "prisma";
    globalForOperating.companyBrainOperatingRepository =
      repositoryMode === "file"
        ? new FileOperatingRepository(
            process.env.OPERATING_FILE_PATH ?? path.join(process.cwd(), ".data", "operating.json"),
          )
        : new PrismaOperatingRepository();
  }

  return globalForOperating.companyBrainOperatingRepository;
}

export function operatingId(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join(":")).digest("hex").slice(0, 24);
}

function mapWorkflow(workflow: {
  id: string;
  organizationId: string;
  type: WorkflowType;
  title: string;
  description: string;
  cadence: string;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}): OperatingWorkflow {
  return {
    ...workflow,
    metadata: jsonObject(workflow.metadata),
    createdAt: workflow.createdAt.toISOString(),
    updatedAt: workflow.updatedAt.toISOString(),
  };
}

function mapRun(run: Prisma.OperatingWorkflowRunGetPayload<{ include: typeof runInclude }>) {
  const steps = run.steps.map((step) => ({
    id: step.id,
    runId: step.runId,
    title: step.title,
    summary: step.summary,
    sortOrder: step.sortOrder,
    status: step.status,
    metadata: jsonObject(step.metadata),
    createdAt: step.createdAt.toISOString(),
    evidence: step.evidence.map(mapEvidence),
  }));
  return {
    id: run.id,
    organizationId: run.organizationId,
    workflowId: run.workflowId ?? undefined,
    type: run.type,
    title: run.title,
    brief: run.brief,
    status: run.status,
    createdById: run.createdById ?? undefined,
    relatedAlertIds: run.relatedAlertIds,
    relatedRiskScoreIds: run.relatedRiskScoreIds,
    relatedActionIds: run.relatedActionIds,
    metadata: jsonObject(run.metadata),
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    steps,
    evidence: run.evidence.map(mapEvidence),
    actions: run.actions.map((action) => ({
      id: action.id,
      runId: action.runId,
      actionId: action.actionId,
      createdAt: action.createdAt.toISOString(),
    })),
  } satisfies OperatingWorkflowRun;
}

function mapEvidence(evidence: {
  id: string;
  runId: string;
  stepId: string | null;
  sourceArtifactId: string;
  graphNodeId: string | null;
  graphEdgeId: string | null;
  quote: string;
  confidence: number;
  metadata: unknown;
  createdAt: Date;
}): OperatingWorkflowEvidence {
  return {
    id: evidence.id,
    runId: evidence.runId,
    stepId: evidence.stepId ?? undefined,
    sourceArtifactId: evidence.sourceArtifactId,
    graphNodeId: evidence.graphNodeId ?? undefined,
    graphEdgeId: evidence.graphEdgeId ?? undefined,
    quote: evidence.quote,
    confidence: evidence.confidence,
    metadata: jsonObject(evidence.metadata),
    createdAt: evidence.createdAt.toISOString(),
  };
}

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
