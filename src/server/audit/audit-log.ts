import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "@/types/company-brain";
import { prisma } from "@/server/db/prisma";

export type AuditAction =
  | "AUTH_PLACEHOLDER_USED"
  | "SOURCE_CONNECTED"
  | "SOURCE_SYNC_REQUESTED"
  | "ARTIFACT_INGESTED"
  | "QUERY_CREATED"
  | "QUERY_ANSWERED"
  | "PERMISSION_CHECKED"
  | "GRAPH_EXTRACTION_REQUESTED"
  | "GRAPH_EXTRACTED"
  | "GRAPH_QUERY_CREATED"
  | "GRAPH_QUERY_ANSWERED"
  | "OPERATING_REPORT_GENERATED"
  | "INTELLIGENCE_ALERTS_GENERATED"
  | "ALERT_STATUS_CHANGED"
  | "ALERT_FEEDBACK_RECORDED"
  | "RISK_SCORES_RECALCULATED"
  | "INTELLIGENCE_QUERY_ANSWERED"
  | "ACTION_PROPOSED"
  | "ACTION_EDITED"
  | "ACTION_APPROVED"
  | "ACTION_REJECTED"
  | "ACTION_EXECUTION_REQUESTED"
  | "ACTION_EXECUTED"
  | "ACTION_FAILED"
  | "ACTION_QUERY_ANSWERED"
  | "WORKFLOW_RUN_CREATED"
  | "WORKFLOW_RUN_COMPLETED"
  | "DEMO_MODE_RUN"
  | "OPERATING_QUERY_ANSWERED"
  | "JOB_ENQUEUED"
  | "JOB_COMPLETED"
  | "JOB_FAILED";

export type AuditEvent = {
  organizationId: string;
  actorUserId?: string;
  action: AuditAction;
  subjectType: string;
  subjectId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
};

const inMemoryAuditEvents: AuditEvent[] = [];

export async function recordAuditEvent(
  actor: AuthenticatedUser,
  event: Omit<AuditEvent, "organizationId" | "actorUserId" | "createdAt">,
): Promise<AuditEvent> {
  const auditEvent: AuditEvent = {
    ...event,
    organizationId: actor.organizationId,
    actorUserId: actor.id,
    createdAt: new Date().toISOString(),
  };

  inMemoryAuditEvents.push(auditEvent);

  await persistAuditEvent(actor, auditEvent);

  return auditEvent;
}

export function listInMemoryAuditEvents(): AuditEvent[] {
  return [...inMemoryAuditEvents];
}

async function persistAuditEvent(actor: AuthenticatedUser, event: AuditEvent): Promise<void> {
  if (process.env.MEMORY_REPOSITORY === "file" || !process.env.DATABASE_URL) {
    return;
  }

  await prisma.organization.upsert({
    where: { id: actor.organizationId },
    update: {},
    create: {
      id: actor.organizationId,
      name: "Local Demo Organization",
      slug: actor.organizationId,
    },
  });

  await prisma.user.upsert({
    where: {
      organizationId_email: {
        organizationId: actor.organizationId,
        email: actor.email,
      },
    },
    update: {
      name: actor.name,
      role: actor.role,
    },
    create: {
      id: actor.id,
      organizationId: actor.organizationId,
      email: actor.email,
      name: actor.name,
      role: actor.role,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: event.organizationId,
      actorUserId: event.actorUserId,
      action: event.action,
      subjectType: event.subjectType,
      subjectId: event.subjectId,
      metadata: (event.metadata ?? {}) as Prisma.InputJsonValue,
      createdAt: new Date(event.createdAt),
    },
  });
}
