-- CreateEnum
CREATE TYPE "ActionType" AS ENUM ('CREATE_LINEAR_ISSUE', 'CREATE_JIRA_ISSUE', 'DRAFT_SLACK_MESSAGE', 'DRAFT_CUSTOMER_EMAIL', 'CREATE_NOTION_DOC', 'UPDATE_NOTION_DOC', 'GENERATE_PRODUCT_SPEC', 'GENERATE_WEEKLY_UPDATE', 'CREATE_ENGINEERING_TASK', 'LINK_PROMISE_TO_TASK', 'ESCALATE_BLOCKED_PROJECT', 'ASSIGN_OWNER', 'ADD_REPORT_RECOMMENDATION');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('proposed', 'pending_approval', 'approved', 'rejected', 'executing', 'executed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "ActionApprovalDecision" AS ENUM ('approved', 'rejected');

-- CreateEnum
CREATE TYPE "ActionExecutionStatus" AS ENUM ('success', 'failed');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'ACTION_PROPOSED';
ALTER TYPE "AuditAction" ADD VALUE 'ACTION_EDITED';
ALTER TYPE "AuditAction" ADD VALUE 'ACTION_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'ACTION_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE 'ACTION_EXECUTION_REQUESTED';
ALTER TYPE "AuditAction" ADD VALUE 'ACTION_EXECUTED';
ALTER TYPE "AuditAction" ADD VALUE 'ACTION_FAILED';
ALTER TYPE "AuditAction" ADD VALUE 'ACTION_QUERY_ANSWERED';

-- CreateTable
CREATE TABLE "ProposedAction" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "ActionType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "targetIntegration" TEXT NOT NULL,
    "inputPayload" JSONB NOT NULL DEFAULT '{}',
    "previewOutput" TEXT NOT NULL,
    "status" "ActionStatus" NOT NULL DEFAULT 'proposed',
    "requiredPermissions" TEXT[],
    "relatedAlertId" TEXT,
    "relatedRiskScoreId" TEXT,
    "relatedReportId" TEXT,
    "relatedGraphNodeIds" TEXT[],
    "relatedArtifactIds" TEXT[],
    "confidence" DOUBLE PRECISION NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "createdById" TEXT,
    "approvedById" TEXT,
    "executedAt" TIMESTAMP(3),
    "auditMetadata" JSONB NOT NULL DEFAULT '{}',
    "rejectionReason" TEXT NOT NULL DEFAULT '',
    "errorDetails" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProposedAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProposedActionEvidence" (
    "id" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "sourceArtifactId" TEXT NOT NULL,
    "graphNodeId" TEXT,
    "graphEdgeId" TEXT,
    "quote" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProposedActionEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionApproval" (
    "id" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT,
    "decision" "ActionApprovalDecision" NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "payloadSnapshot" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionExecution" (
    "id" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "status" "ActionExecutionStatus" NOT NULL,
    "adapter" TEXT NOT NULL,
    "requestPayload" JSONB NOT NULL DEFAULT '{}',
    "result" JSONB NOT NULL DEFAULT '{}',
    "errorDetails" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actionType" "ActionType" NOT NULL,
    "targetIntegration" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "defaultPayload" JSONB NOT NULL DEFAULT '{}',
    "requiredPermissions" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActionTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProposedAction_organizationId_status_idx" ON "ProposedAction"("organizationId", "status");

-- CreateIndex
CREATE INDEX "ProposedAction_organizationId_type_idx" ON "ProposedAction"("organizationId", "type");

-- CreateIndex
CREATE INDEX "ProposedAction_relatedAlertId_idx" ON "ProposedAction"("relatedAlertId");

-- CreateIndex
CREATE INDEX "ProposedAction_relatedRiskScoreId_idx" ON "ProposedAction"("relatedRiskScoreId");

-- CreateIndex
CREATE UNIQUE INDEX "ProposedAction_organizationId_dedupeKey_key" ON "ProposedAction"("organizationId", "dedupeKey");

-- CreateIndex
CREATE INDEX "ProposedActionEvidence_actionId_idx" ON "ProposedActionEvidence"("actionId");

-- CreateIndex
CREATE INDEX "ProposedActionEvidence_sourceArtifactId_idx" ON "ProposedActionEvidence"("sourceArtifactId");

-- CreateIndex
CREATE INDEX "ProposedActionEvidence_graphNodeId_idx" ON "ProposedActionEvidence"("graphNodeId");

-- CreateIndex
CREATE INDEX "ProposedActionEvidence_graphEdgeId_idx" ON "ProposedActionEvidence"("graphEdgeId");

-- CreateIndex
CREATE INDEX "ActionApproval_organizationId_createdAt_idx" ON "ActionApproval"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "ActionApproval_actionId_idx" ON "ActionApproval"("actionId");

-- CreateIndex
CREATE INDEX "ActionExecution_organizationId_createdAt_idx" ON "ActionExecution"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "ActionExecution_actionId_idx" ON "ActionExecution"("actionId");

-- CreateIndex
CREATE INDEX "ActionTemplate_organizationId_actionType_idx" ON "ActionTemplate"("organizationId", "actionType");

-- CreateIndex
CREATE UNIQUE INDEX "ActionTemplate_organizationId_actionType_targetIntegration_key" ON "ActionTemplate"("organizationId", "actionType", "targetIntegration");

-- AddForeignKey
ALTER TABLE "ProposedAction" ADD CONSTRAINT "ProposedAction_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedAction" ADD CONSTRAINT "ProposedAction_relatedAlertId_fkey" FOREIGN KEY ("relatedAlertId") REFERENCES "IntelligenceAlert"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedAction" ADD CONSTRAINT "ProposedAction_relatedRiskScoreId_fkey" FOREIGN KEY ("relatedRiskScoreId") REFERENCES "RiskScore"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedAction" ADD CONSTRAINT "ProposedAction_relatedReportId_fkey" FOREIGN KEY ("relatedReportId") REFERENCES "OperatingReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedAction" ADD CONSTRAINT "ProposedAction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedAction" ADD CONSTRAINT "ProposedAction_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedActionEvidence" ADD CONSTRAINT "ProposedActionEvidence_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "ProposedAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedActionEvidence" ADD CONSTRAINT "ProposedActionEvidence_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedActionEvidence" ADD CONSTRAINT "ProposedActionEvidence_graphNodeId_fkey" FOREIGN KEY ("graphNodeId") REFERENCES "GraphNode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProposedActionEvidence" ADD CONSTRAINT "ProposedActionEvidence_graphEdgeId_fkey" FOREIGN KEY ("graphEdgeId") REFERENCES "GraphEdge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionApproval" ADD CONSTRAINT "ActionApproval_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "ProposedAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionApproval" ADD CONSTRAINT "ActionApproval_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionExecution" ADD CONSTRAINT "ActionExecution_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "ProposedAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionTemplate" ADD CONSTRAINT "ActionTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
