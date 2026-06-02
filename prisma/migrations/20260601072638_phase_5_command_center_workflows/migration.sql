-- CreateEnum
CREATE TYPE "WorkflowType" AS ENUM ('WEEKLY_LEADERSHIP_REVIEW', 'PRODUCT_PLANNING', 'SPRINT_PLANNING', 'CUSTOMER_RISK_REVIEW', 'SUPPORT_ESCALATION_REVIEW', 'ROADMAP_EVIDENCE_REVIEW', 'POSTMORTEM_GENERATION', 'INVESTOR_UPDATE_PREP');

-- CreateEnum
CREATE TYPE "WorkflowRunStatus" AS ENUM ('generated', 'reviewed', 'archived');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'WORKFLOW_RUN_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'WORKFLOW_RUN_COMPLETED';
ALTER TYPE "AuditAction" ADD VALUE 'DEMO_MODE_RUN';
ALTER TYPE "AuditAction" ADD VALUE 'OPERATING_QUERY_ANSWERED';

-- CreateTable
CREATE TABLE "OperatingWorkflow" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "WorkflowType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "cadence" TEXT NOT NULL DEFAULT '',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OperatingWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatingWorkflowRun" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workflowId" TEXT,
    "type" "WorkflowType" NOT NULL,
    "title" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "status" "WorkflowRunStatus" NOT NULL DEFAULT 'generated',
    "createdById" TEXT,
    "relatedAlertIds" TEXT[],
    "relatedRiskScoreIds" TEXT[],
    "relatedActionIds" TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OperatingWorkflowRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatingWorkflowStep" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'generated',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperatingWorkflowStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatingWorkflowEvidence" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "stepId" TEXT,
    "sourceArtifactId" TEXT NOT NULL,
    "graphNodeId" TEXT,
    "graphEdgeId" TEXT,
    "quote" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperatingWorkflowEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowRunAction" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowRunAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OperatingWorkflow_organizationId_type_idx" ON "OperatingWorkflow"("organizationId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "OperatingWorkflow_organizationId_type_key" ON "OperatingWorkflow"("organizationId", "type");

-- CreateIndex
CREATE INDEX "OperatingWorkflowRun_organizationId_createdAt_idx" ON "OperatingWorkflowRun"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "OperatingWorkflowRun_organizationId_type_idx" ON "OperatingWorkflowRun"("organizationId", "type");

-- CreateIndex
CREATE INDEX "OperatingWorkflowStep_runId_sortOrder_idx" ON "OperatingWorkflowStep"("runId", "sortOrder");

-- CreateIndex
CREATE INDEX "OperatingWorkflowEvidence_runId_idx" ON "OperatingWorkflowEvidence"("runId");

-- CreateIndex
CREATE INDEX "OperatingWorkflowEvidence_stepId_idx" ON "OperatingWorkflowEvidence"("stepId");

-- CreateIndex
CREATE INDEX "OperatingWorkflowEvidence_sourceArtifactId_idx" ON "OperatingWorkflowEvidence"("sourceArtifactId");

-- CreateIndex
CREATE INDEX "WorkflowRunAction_actionId_idx" ON "WorkflowRunAction"("actionId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowRunAction_runId_actionId_key" ON "WorkflowRunAction"("runId", "actionId");

-- AddForeignKey
ALTER TABLE "OperatingWorkflow" ADD CONSTRAINT "OperatingWorkflow_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowRun" ADD CONSTRAINT "OperatingWorkflowRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowRun" ADD CONSTRAINT "OperatingWorkflowRun_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "OperatingWorkflow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowRun" ADD CONSTRAINT "OperatingWorkflowRun_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowStep" ADD CONSTRAINT "OperatingWorkflowStep_runId_fkey" FOREIGN KEY ("runId") REFERENCES "OperatingWorkflowRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowEvidence" ADD CONSTRAINT "OperatingWorkflowEvidence_runId_fkey" FOREIGN KEY ("runId") REFERENCES "OperatingWorkflowRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowEvidence" ADD CONSTRAINT "OperatingWorkflowEvidence_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "OperatingWorkflowStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowEvidence" ADD CONSTRAINT "OperatingWorkflowEvidence_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowEvidence" ADD CONSTRAINT "OperatingWorkflowEvidence_graphNodeId_fkey" FOREIGN KEY ("graphNodeId") REFERENCES "GraphNode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingWorkflowEvidence" ADD CONSTRAINT "OperatingWorkflowEvidence_graphEdgeId_fkey" FOREIGN KEY ("graphEdgeId") REFERENCES "GraphEdge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowRunAction" ADD CONSTRAINT "WorkflowRunAction_runId_fkey" FOREIGN KEY ("runId") REFERENCES "OperatingWorkflowRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowRunAction" ADD CONSTRAINT "WorkflowRunAction_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "ProposedAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
