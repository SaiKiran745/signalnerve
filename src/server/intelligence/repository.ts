import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import type {
  AlertFeedback,
  AlertStatus,
  AuthenticatedUser,
  EvidenceConfidence,
  FeedbackSignal,
  IntelligenceAlert,
  IntelligenceEvidence,
  OperatingReport,
  OperatingReportSection,
  RiskScore,
} from "@/types/company-brain";
import { prisma } from "@/server/db/prisma";

export type OperatingReportDraft = Omit<
  OperatingReport,
  "id" | "createdAt" | "updatedAt" | "sections"
> & {
  sections: Array<
    Omit<OperatingReportSection, "id" | "reportId" | "createdAt" | "evidence"> & {
      evidence: Array<Omit<IntelligenceEvidence, "id" | "createdAt">>;
    }
  >;
};

export type AlertDraft = Omit<
  IntelligenceAlert,
  "id" | "createdAt" | "updatedAt" | "evidence" | "feedback"
> & {
  evidence: Array<Omit<IntelligenceEvidence, "id" | "createdAt">>;
};

export type RiskScoreDraft = Omit<RiskScore, "id" | "createdAt" | "updatedAt">;

export interface IntelligenceRepository {
  saveReport(user: AuthenticatedUser, report: OperatingReportDraft): Promise<OperatingReport>;
  listReports(organizationId: string): Promise<OperatingReport[]>;
  getReport(organizationId: string, reportId: string): Promise<OperatingReport | undefined>;
  upsertAlerts(alerts: AlertDraft[]): Promise<IntelligenceAlert[]>;
  listAlerts(organizationId: string): Promise<IntelligenceAlert[]>;
  getAlert(organizationId: string, alertId: string): Promise<IntelligenceAlert | undefined>;
  updateAlertStatus(
    organizationId: string,
    alertId: string,
    status: AlertStatus,
  ): Promise<IntelligenceAlert | undefined>;
  addFeedback(
    user: AuthenticatedUser,
    alertId: string,
    feedback: FeedbackSignal,
  ): Promise<AlertFeedback>;
  listFeedback(organizationId: string): Promise<AlertFeedback[]>;
  upsertRiskScores(scores: RiskScoreDraft[]): Promise<RiskScore[]>;
  listRiskScores(organizationId: string): Promise<RiskScore[]>;
  reset(organizationId: string): Promise<void>;
}

type IntelligenceState = {
  reports: OperatingReport[];
  alerts: IntelligenceAlert[];
  risks: RiskScore[];
};

class FileIntelligenceRepository implements IntelligenceRepository {
  constructor(private readonly filePath: string) {}

  async saveReport(
    _user: AuthenticatedUser,
    draft: OperatingReportDraft,
  ): Promise<OperatingReport> {
    const state = await this.read();
    const reportId = idFor("report", draft.organizationId, draft.weekStart, draft.weekEnd);
    const now = new Date().toISOString();
    const report: OperatingReport = {
      ...draft,
      id: reportId,
      createdAt: now,
      updatedAt: now,
      sections: draft.sections.map((section, index) => ({
        ...section,
        id: idFor("report-section", reportId, section.title),
        reportId,
        confidence: section.confidence as EvidenceConfidence,
        createdAt: now,
        sortOrder: section.sortOrder ?? index,
        evidence: section.evidence.map((evidence) => ({
          ...evidence,
          id: idFor("report-evidence", reportId, section.title, evidence.quote),
          createdAt: now,
        })),
      })),
    };

    state.reports = [report, ...state.reports.filter((item) => item.id !== report.id)].filter(
      (item) => item.organizationId === draft.organizationId || item.organizationId,
    );
    await this.write(state);
    return report;
  }

  async listReports(organizationId: string): Promise<OperatingReport[]> {
    const state = await this.read();
    return state.reports
      .filter((report) => report.organizationId === organizationId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  async getReport(organizationId: string, reportId: string): Promise<OperatingReport | undefined> {
    return (await this.listReports(organizationId)).find((report) => report.id === reportId);
  }

  async upsertAlerts(alerts: AlertDraft[]): Promise<IntelligenceAlert[]> {
    const state = await this.read();
    const now = new Date().toISOString();
    const stored: IntelligenceAlert[] = [];

    for (const draft of alerts) {
      const existing = state.alerts.find(
        (alert) =>
          alert.organizationId === draft.organizationId && alert.dedupeKey === draft.dedupeKey,
      );
      const evidenceSignature = draft.evidence
        .map((evidence) => evidence.sourceArtifactId)
        .join("|");
      const existingSignature = existing?.evidence
        .map((evidence) => evidence.sourceArtifactId)
        .join("|");
      const status =
        existing &&
        ["resolved", "dismissed"].includes(existing.status) &&
        evidenceSignature === existingSignature
          ? existing.status
          : draft.status;
      const alert: IntelligenceAlert = {
        ...draft,
        id: existing?.id ?? idFor("alert", draft.organizationId, draft.dedupeKey),
        status,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        evidence: draft.evidence.map((evidence) => ({
          ...evidence,
          id: idFor("alert-evidence", draft.organizationId, draft.dedupeKey, evidence.quote),
          createdAt: existing?.createdAt ?? now,
        })),
        feedback: existing?.feedback ?? [],
      };

      state.alerts = state.alerts.filter((item) => item.id !== alert.id);
      state.alerts.push(alert);
      stored.push(alert);
    }

    await this.write(state);
    return stored;
  }

  async listAlerts(organizationId: string): Promise<IntelligenceAlert[]> {
    const state = await this.read();
    return state.alerts
      .filter((alert) => alert.organizationId === organizationId)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  async getAlert(organizationId: string, alertId: string): Promise<IntelligenceAlert | undefined> {
    return (await this.listAlerts(organizationId)).find((alert) => alert.id === alertId);
  }

  async updateAlertStatus(
    organizationId: string,
    alertId: string,
    status: AlertStatus,
  ): Promise<IntelligenceAlert | undefined> {
    const state = await this.read();
    const alert = state.alerts.find(
      (item) => item.organizationId === organizationId && item.id === alertId,
    );

    if (!alert) {
      return undefined;
    }

    alert.status = status;
    alert.updatedAt = new Date().toISOString();
    await this.write(state);
    return alert;
  }

  async addFeedback(
    user: AuthenticatedUser,
    alertId: string,
    feedback: FeedbackSignal,
  ): Promise<AlertFeedback> {
    const state = await this.read();
    const alert = state.alerts.find(
      (item) => item.organizationId === user.organizationId && item.id === alertId,
    );

    if (!alert) {
      throw new Error(`Alert not found: ${alertId}`);
    }

    const stored: AlertFeedback = {
      id: idFor("feedback", alertId, Date.now().toString()),
      alertId,
      organizationId: user.organizationId,
      userId: user.id,
      useful: feedback.useful,
      correct: feedback.correct,
      actionTaken: feedback.actionTaken,
      resolved: feedback.resolved,
      note: feedback.note ?? "",
      createdAt: new Date().toISOString(),
    };

    alert.feedback.push(stored);
    alert.updatedAt = new Date().toISOString();
    await this.write(state);
    return stored;
  }

  async listFeedback(organizationId: string): Promise<AlertFeedback[]> {
    const state = await this.read();
    return state.alerts
      .filter((alert) => alert.organizationId === organizationId)
      .flatMap((alert) => alert.feedback);
  }

  async upsertRiskScores(scores: RiskScoreDraft[]): Promise<RiskScore[]> {
    const state = await this.read();
    const now = new Date().toISOString();
    const stored = scores.map((score) => ({
      ...score,
      id: idFor("risk", score.organizationId, score.type, score.subjectId),
      createdAt:
        state.risks.find(
          (item) =>
            item.organizationId === score.organizationId &&
            item.type === score.type &&
            item.subjectId === score.subjectId,
        )?.createdAt ?? now,
      updatedAt: now,
    }));

    for (const score of stored) {
      state.risks = state.risks.filter((item) => item.id !== score.id);
      state.risks.push(score);
    }

    await this.write(state);
    return stored;
  }

  async listRiskScores(organizationId: string): Promise<RiskScore[]> {
    const state = await this.read();
    return state.risks
      .filter((risk) => risk.organizationId === organizationId)
      .sort((left, right) => right.score - left.score);
  }

  async reset(organizationId: string): Promise<void> {
    const state = await this.read();
    state.reports = state.reports.filter((report) => report.organizationId !== organizationId);
    state.alerts = state.alerts.filter((alert) => alert.organizationId !== organizationId);
    state.risks = state.risks.filter((risk) => risk.organizationId !== organizationId);
    await this.write(state);
  }

  private async read(): Promise<IntelligenceState> {
    if (!fs.existsSync(this.filePath)) {
      return { reports: [], alerts: [], risks: [] };
    }

    return JSON.parse(await fs.promises.readFile(this.filePath, "utf8")) as IntelligenceState;
  }

  private async write(state: IntelligenceState): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.promises.writeFile(this.filePath, JSON.stringify(state, null, 2));
  }
}

class PrismaIntelligenceRepository implements IntelligenceRepository {
  async saveReport(user: AuthenticatedUser, draft: OperatingReportDraft): Promise<OperatingReport> {
    const report = await prisma.operatingReport.create({
      data: {
        organizationId: draft.organizationId,
        title: draft.title,
        weekStart: new Date(draft.weekStart),
        weekEnd: new Date(draft.weekEnd),
        summary: draft.summary,
        status: draft.status,
        generatedById: user.id,
        metadata: draft.metadata as Prisma.InputJsonValue,
        sections: {
          create: draft.sections.map((section) => ({
            title: section.title,
            summary: section.summary,
            sortOrder: section.sortOrder,
            confidence: section.confidence,
            metadata: section.metadata as Prisma.InputJsonValue,
            evidence: {
              create: section.evidence.map((evidence) => ({
                sourceArtifactId: evidence.sourceArtifactId,
                graphNodeId: evidence.graphNodeId,
                graphEdgeId: evidence.graphEdgeId,
                quote: evidence.quote,
                confidence: evidence.confidence,
                metadata: evidence.metadata as Prisma.InputJsonValue,
              })),
            },
          })),
        },
      },
      include: reportInclude,
    });

    return mapReport(report);
  }

  async listReports(organizationId: string): Promise<OperatingReport[]> {
    const reports = await prisma.operatingReport.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: reportInclude,
    });

    return reports.map(mapReport);
  }

  async getReport(organizationId: string, reportId: string): Promise<OperatingReport | undefined> {
    const report = await prisma.operatingReport.findFirst({
      where: { id: reportId, organizationId },
      include: reportInclude,
    });

    return report ? mapReport(report) : undefined;
  }

  async upsertAlerts(alerts: AlertDraft[]): Promise<IntelligenceAlert[]> {
    const stored: IntelligenceAlert[] = [];

    for (const draft of alerts) {
      const sanitized = await sanitizeAlertDraftEvidence(draft);
      if (sanitized.evidence.length === 0) {
        continue;
      }
      const existing = await prisma.intelligenceAlert.findUnique({
        where: {
          organizationId_dedupeKey: {
            organizationId: sanitized.organizationId,
            dedupeKey: sanitized.dedupeKey,
          },
        },
        include: alertInclude,
      });
      const nextStatus = preserveClosedStatus(existing ? mapAlert(existing) : undefined, sanitized);

      const alert = await prisma.intelligenceAlert.upsert({
        where: {
          organizationId_dedupeKey: {
            organizationId: sanitized.organizationId,
            dedupeKey: sanitized.dedupeKey,
          },
        },
        update: {
          severity: sanitized.severity,
          title: sanitized.title,
          explanation: sanitized.explanation,
          suggestedAction: sanitized.suggestedAction,
          status: nextStatus,
          confidence: sanitized.confidence,
          relatedGraphNodeIds: sanitized.relatedGraphNodeIds,
          relatedArtifactIds: sanitized.relatedArtifactIds,
          metadata: sanitized.metadata as Prisma.InputJsonValue,
          evidence: {
            deleteMany: {},
            create: sanitized.evidence.map((evidence) => ({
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
          organizationId: sanitized.organizationId,
          type: sanitized.type,
          severity: sanitized.severity,
          title: sanitized.title,
          explanation: sanitized.explanation,
          suggestedAction: sanitized.suggestedAction,
          status: sanitized.status,
          confidence: sanitized.confidence,
          dedupeKey: sanitized.dedupeKey,
          relatedGraphNodeIds: sanitized.relatedGraphNodeIds,
          relatedArtifactIds: sanitized.relatedArtifactIds,
          metadata: sanitized.metadata as Prisma.InputJsonValue,
          evidence: {
            create: sanitized.evidence.map((evidence) => ({
              sourceArtifactId: evidence.sourceArtifactId,
              graphNodeId: evidence.graphNodeId,
              graphEdgeId: evidence.graphEdgeId,
              quote: evidence.quote,
              confidence: evidence.confidence,
              metadata: evidence.metadata as Prisma.InputJsonValue,
            })),
          },
        },
        include: alertInclude,
      });

      stored.push(mapAlert(alert));
    }

    return stored;
  }

  async listAlerts(organizationId: string): Promise<IntelligenceAlert[]> {
    const alerts = await prisma.intelligenceAlert.findMany({
      where: { organizationId },
      orderBy: [{ status: "asc" }, { severity: "desc" }, { updatedAt: "desc" }],
      include: alertInclude,
    });

    return alerts.map(mapAlert);
  }

  async getAlert(organizationId: string, alertId: string): Promise<IntelligenceAlert | undefined> {
    const alert = await prisma.intelligenceAlert.findFirst({
      where: { id: alertId, organizationId },
      include: alertInclude,
    });

    return alert ? mapAlert(alert) : undefined;
  }

  async updateAlertStatus(
    organizationId: string,
    alertId: string,
    status: AlertStatus,
  ): Promise<IntelligenceAlert | undefined> {
    const alert = await prisma.intelligenceAlert.update({
      where: { id: alertId },
      data: { status },
      include: alertInclude,
    });

    return alert.organizationId === organizationId ? mapAlert(alert) : undefined;
  }

  async addFeedback(
    user: AuthenticatedUser,
    alertId: string,
    feedback: FeedbackSignal,
  ): Promise<AlertFeedback> {
    const stored = await prisma.alertFeedback.create({
      data: {
        alertId,
        organizationId: user.organizationId,
        userId: user.id,
        useful: feedback.useful,
        correct: feedback.correct,
        actionTaken: feedback.actionTaken,
        resolved: feedback.resolved,
        note: feedback.note ?? "",
      },
    });

    return mapFeedback(stored);
  }

  async listFeedback(organizationId: string): Promise<AlertFeedback[]> {
    const feedback = await prisma.alertFeedback.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
    });

    return feedback.map(mapFeedback);
  }

  async upsertRiskScores(scores: RiskScoreDraft[]): Promise<RiskScore[]> {
    const stored: RiskScore[] = [];

    for (const score of scores) {
      const risk = await prisma.riskScore.upsert({
        where: {
          organizationId_type_subjectId: {
            organizationId: score.organizationId,
            type: score.type,
            subjectId: score.subjectId,
          },
        },
        update: riskWriteData(score),
        create: riskWriteData(score),
      });

      stored.push(mapRisk(risk));
    }

    return stored;
  }

  async listRiskScores(organizationId: string): Promise<RiskScore[]> {
    const scores = await prisma.riskScore.findMany({
      where: { organizationId },
      orderBy: { score: "desc" },
    });

    return scores.map(mapRisk);
  }

  async reset(organizationId: string): Promise<void> {
    await prisma.alertFeedback.deleteMany({ where: { organizationId } });
    await prisma.intelligenceAlertEvidence.deleteMany({
      where: { alert: { organizationId } },
    });
    await prisma.intelligenceAlert.deleteMany({ where: { organizationId } });
    await prisma.operatingReportEvidence.deleteMany({
      where: { section: { report: { organizationId } } },
    });
    await prisma.operatingReportSection.deleteMany({
      where: { report: { organizationId } },
    });
    await prisma.operatingReport.deleteMany({ where: { organizationId } });
    await prisma.riskScore.deleteMany({ where: { organizationId } });
  }
}

const reportInclude = {
  sections: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      evidence: true,
    },
  },
};

const alertInclude = {
  evidence: true,
  feedback: {
    orderBy: { createdAt: "desc" as const },
  },
};

const globalForIntelligence = globalThis as unknown as {
  companyBrainIntelligenceRepository?: IntelligenceRepository;
};

export function createFileIntelligenceRepository(filePath: string): IntelligenceRepository {
  return new FileIntelligenceRepository(filePath);
}

export function setIntelligenceRepository(repository: IntelligenceRepository): void {
  globalForIntelligence.companyBrainIntelligenceRepository = repository;
}

export function getIntelligenceRepository(): IntelligenceRepository {
  if (!globalForIntelligence.companyBrainIntelligenceRepository) {
    const repositoryMode = process.env.MEMORY_REPOSITORY ?? "prisma";
    globalForIntelligence.companyBrainIntelligenceRepository =
      repositoryMode === "file"
        ? new FileIntelligenceRepository(
            process.env.INTELLIGENCE_FILE_PATH ??
              path.join(process.cwd(), ".data", "intelligence.json"),
          )
        : new PrismaIntelligenceRepository();
  }

  return globalForIntelligence.companyBrainIntelligenceRepository;
}

export function intelligenceId(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join(":")).digest("hex").slice(0, 24);
}

function preserveClosedStatus(existing: IntelligenceAlert | undefined, draft: AlertDraft) {
  if (!existing || !["resolved", "dismissed"].includes(existing.status)) {
    return draft.status;
  }

  const previousEvidence = existing.evidence.map((evidence) => evidence.sourceArtifactId).join("|");
  const nextEvidence = draft.evidence.map((evidence) => evidence.sourceArtifactId).join("|");

  return previousEvidence === nextEvidence ? existing.status : draft.status;
}

async function sanitizeAlertDraftEvidence(draft: AlertDraft): Promise<AlertDraft> {
  const requestedArtifactIds = Array.from(
    new Set(draft.evidence.map((evidence) => evidence.sourceArtifactId).filter(Boolean)),
  );

  if (requestedArtifactIds.length === 0) {
    return { ...draft, evidence: [], relatedArtifactIds: [] };
  }

  const existingArtifacts = await prisma.sourceArtifact.findMany({
    where: {
      organizationId: draft.organizationId,
      id: { in: requestedArtifactIds },
    },
    select: { id: true },
  });
  const existingArtifactIds = new Set(existingArtifacts.map((artifact) => artifact.id));
  const evidence = draft.evidence.filter((item) => existingArtifactIds.has(item.sourceArtifactId));
  const droppedCount = draft.evidence.length - evidence.length;

  if (droppedCount > 0) {
    console.warn("Skipped intelligence alert evidence with missing source artifacts", {
      organizationId: draft.organizationId,
      dedupeKey: draft.dedupeKey,
      droppedCount,
    });
  }

  return {
    ...draft,
    relatedArtifactIds: draft.relatedArtifactIds.filter((id) => existingArtifactIds.has(id)),
    evidence,
  };
}

function riskWriteData(score: RiskScoreDraft) {
  return {
    organizationId: score.organizationId,
    type: score.type,
    subjectType: score.subjectType,
    subjectId: score.subjectId,
    subjectName: score.subjectName,
    score: score.score,
    level: score.level,
    reason: score.reason,
    confidence: score.confidence,
    recommendedAction: score.recommendedAction,
    relatedGraphNodeIds: score.relatedGraphNodeIds,
    relatedArtifactIds: score.relatedArtifactIds,
    evidence: score.evidence as unknown as Prisma.InputJsonValue,
    metadata: score.metadata as Prisma.InputJsonValue,
  };
}

function mapReport(report: Prisma.OperatingReportGetPayload<{ include: typeof reportInclude }>) {
  return {
    id: report.id,
    organizationId: report.organizationId,
    title: report.title,
    weekStart: report.weekStart.toISOString(),
    weekEnd: report.weekEnd.toISOString(),
    summary: report.summary,
    status: report.status,
    generatedById: report.generatedById ?? undefined,
    metadata: jsonObject(report.metadata),
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    sections: report.sections.map((section) => ({
      id: section.id,
      reportId: section.reportId,
      title: section.title,
      summary: section.summary,
      sortOrder: section.sortOrder,
      confidence: section.confidence as EvidenceConfidence,
      metadata: jsonObject(section.metadata),
      createdAt: section.createdAt.toISOString(),
      evidence: section.evidence.map(mapEvidence),
    })),
  } satisfies OperatingReport;
}

function mapAlert(alert: Prisma.IntelligenceAlertGetPayload<{ include: typeof alertInclude }>) {
  return {
    id: alert.id,
    organizationId: alert.organizationId,
    type: alert.type,
    severity: alert.severity,
    title: alert.title,
    explanation: alert.explanation,
    suggestedAction: alert.suggestedAction,
    status: alert.status,
    confidence: alert.confidence,
    dedupeKey: alert.dedupeKey,
    relatedGraphNodeIds: alert.relatedGraphNodeIds,
    relatedArtifactIds: alert.relatedArtifactIds,
    metadata: jsonObject(alert.metadata),
    createdAt: alert.createdAt.toISOString(),
    updatedAt: alert.updatedAt.toISOString(),
    evidence: alert.evidence.map(mapEvidence),
    feedback: alert.feedback.map(mapFeedback),
  } satisfies IntelligenceAlert;
}

function mapEvidence(evidence: {
  id: string;
  sourceArtifactId: string;
  graphNodeId: string | null;
  graphEdgeId: string | null;
  quote: string;
  confidence: number;
  metadata: unknown;
  createdAt: Date;
}): IntelligenceEvidence {
  return {
    id: evidence.id,
    sourceArtifactId: evidence.sourceArtifactId,
    graphNodeId: evidence.graphNodeId ?? undefined,
    graphEdgeId: evidence.graphEdgeId ?? undefined,
    quote: evidence.quote,
    confidence: evidence.confidence,
    metadata: jsonObject(evidence.metadata),
    createdAt: evidence.createdAt.toISOString(),
  };
}

function mapFeedback(feedback: {
  id: string;
  alertId: string;
  organizationId: string;
  userId: string | null;
  useful: boolean | null;
  correct: boolean | null;
  actionTaken: boolean | null;
  resolved: boolean | null;
  note: string;
  createdAt: Date;
}): AlertFeedback {
  return {
    id: feedback.id,
    alertId: feedback.alertId,
    organizationId: feedback.organizationId,
    userId: feedback.userId ?? undefined,
    useful: feedback.useful ?? undefined,
    correct: feedback.correct ?? undefined,
    actionTaken: feedback.actionTaken ?? undefined,
    resolved: feedback.resolved ?? undefined,
    note: feedback.note,
    createdAt: feedback.createdAt.toISOString(),
  };
}

function mapRisk(risk: {
  id: string;
  organizationId: string;
  type: RiskScore["type"];
  subjectType: string;
  subjectId: string;
  subjectName: string;
  score: number;
  level: RiskScore["level"];
  reason: string;
  confidence: number;
  recommendedAction: string;
  relatedGraphNodeIds: string[];
  relatedArtifactIds: string[];
  evidence: unknown;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}): RiskScore {
  return {
    id: risk.id,
    organizationId: risk.organizationId,
    type: risk.type,
    subjectType: risk.subjectType,
    subjectId: risk.subjectId,
    subjectName: risk.subjectName,
    score: risk.score,
    level: risk.level,
    reason: risk.reason,
    confidence: risk.confidence,
    recommendedAction: risk.recommendedAction,
    relatedGraphNodeIds: risk.relatedGraphNodeIds,
    relatedArtifactIds: risk.relatedArtifactIds,
    evidence: Array.isArray(risk.evidence) ? (risk.evidence as RiskScore["evidence"]) : [],
    metadata: jsonObject(risk.metadata),
    createdAt: risk.createdAt.toISOString(),
    updatedAt: risk.updatedAt.toISOString(),
  };
}

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function idFor(...parts: string[]): string {
  return intelligenceId(...parts);
}
