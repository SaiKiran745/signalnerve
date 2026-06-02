-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('draft', 'published');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('CUSTOMER_PROMISE_WITHOUT_TASK', 'REPEATED_CUSTOMER_ISSUE_WITHOUT_BUG', 'ROADMAP_ITEM_WITHOUT_CUSTOMER_EVIDENCE', 'BLOCKED_PROJECT_WITHOUT_OWNER_FOLLOWUP', 'DECISION_WITHOUT_NEXT_ACTION', 'STALE_HIGH_IMPORTANCE_TASK', 'HIGH_VALUE_CUSTOMER_UNRESOLVED_ISSUE', 'ENGINEERING_WORK_DISCONNECTED_FROM_CUSTOMER_VALUE');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('open', 'acknowledged', 'resolved', 'dismissed');

-- CreateEnum
CREATE TYPE "RiskType" AS ENUM ('customer', 'project', 'delivery', 'support', 'promise');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('low', 'medium', 'high', 'critical');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'OPERATING_REPORT_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'INTELLIGENCE_ALERTS_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'ALERT_STATUS_CHANGED';
ALTER TYPE "AuditAction" ADD VALUE 'ALERT_FEEDBACK_RECORDED';
ALTER TYPE "AuditAction" ADD VALUE 'RISK_SCORES_RECALCULATED';
ALTER TYPE "AuditAction" ADD VALUE 'INTELLIGENCE_QUERY_ANSWERED';

-- CreateTable
CREATE TABLE "OperatingReport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "weekEnd" TIMESTAMP(3) NOT NULL,
    "summary" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'published',
    "generatedById" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OperatingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatingReportSection" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "confidence" TEXT NOT NULL DEFAULT 'medium',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperatingReportSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatingReportEvidence" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "sourceArtifactId" TEXT NOT NULL,
    "graphNodeId" TEXT,
    "graphEdgeId" TEXT,
    "quote" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperatingReportEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntelligenceAlert" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "AlertType" NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "suggestedAction" TEXT NOT NULL,
    "status" "AlertStatus" NOT NULL DEFAULT 'open',
    "confidence" DOUBLE PRECISION NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "relatedGraphNodeIds" TEXT[],
    "relatedArtifactIds" TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntelligenceAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntelligenceAlertEvidence" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "sourceArtifactId" TEXT NOT NULL,
    "graphNodeId" TEXT,
    "graphEdgeId" TEXT,
    "quote" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntelligenceAlertEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertFeedback" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT,
    "useful" BOOLEAN,
    "correct" BOOLEAN,
    "actionTaken" BOOLEAN,
    "resolved" BOOLEAN,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlertFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskScore" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "RiskType" NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "subjectName" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "level" "RiskLevel" NOT NULL,
    "reason" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "recommendedAction" TEXT NOT NULL,
    "relatedGraphNodeIds" TEXT[],
    "relatedArtifactIds" TEXT[],
    "evidence" JSONB NOT NULL DEFAULT '[]',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiskScore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OperatingReport_organizationId_createdAt_idx" ON "OperatingReport"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "OperatingReport_organizationId_weekStart_idx" ON "OperatingReport"("organizationId", "weekStart");

-- CreateIndex
CREATE INDEX "OperatingReportSection_reportId_sortOrder_idx" ON "OperatingReportSection"("reportId", "sortOrder");

-- CreateIndex
CREATE INDEX "OperatingReportEvidence_sourceArtifactId_idx" ON "OperatingReportEvidence"("sourceArtifactId");

-- CreateIndex
CREATE INDEX "OperatingReportEvidence_graphNodeId_idx" ON "OperatingReportEvidence"("graphNodeId");

-- CreateIndex
CREATE INDEX "OperatingReportEvidence_graphEdgeId_idx" ON "OperatingReportEvidence"("graphEdgeId");

-- CreateIndex
CREATE INDEX "IntelligenceAlert_organizationId_status_idx" ON "IntelligenceAlert"("organizationId", "status");

-- CreateIndex
CREATE INDEX "IntelligenceAlert_organizationId_type_idx" ON "IntelligenceAlert"("organizationId", "type");

-- CreateIndex
CREATE INDEX "IntelligenceAlert_organizationId_severity_idx" ON "IntelligenceAlert"("organizationId", "severity");

-- CreateIndex
CREATE UNIQUE INDEX "IntelligenceAlert_organizationId_dedupeKey_key" ON "IntelligenceAlert"("organizationId", "dedupeKey");

-- CreateIndex
CREATE INDEX "IntelligenceAlertEvidence_alertId_idx" ON "IntelligenceAlertEvidence"("alertId");

-- CreateIndex
CREATE INDEX "IntelligenceAlertEvidence_sourceArtifactId_idx" ON "IntelligenceAlertEvidence"("sourceArtifactId");

-- CreateIndex
CREATE INDEX "IntelligenceAlertEvidence_graphNodeId_idx" ON "IntelligenceAlertEvidence"("graphNodeId");

-- CreateIndex
CREATE INDEX "IntelligenceAlertEvidence_graphEdgeId_idx" ON "IntelligenceAlertEvidence"("graphEdgeId");

-- CreateIndex
CREATE INDEX "AlertFeedback_organizationId_createdAt_idx" ON "AlertFeedback"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "AlertFeedback_alertId_idx" ON "AlertFeedback"("alertId");

-- CreateIndex
CREATE INDEX "RiskScore_organizationId_level_idx" ON "RiskScore"("organizationId", "level");

-- CreateIndex
CREATE INDEX "RiskScore_organizationId_type_idx" ON "RiskScore"("organizationId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "RiskScore_organizationId_type_subjectId_key" ON "RiskScore"("organizationId", "type", "subjectId");

-- AddForeignKey
ALTER TABLE "OperatingReport" ADD CONSTRAINT "OperatingReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingReport" ADD CONSTRAINT "OperatingReport_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingReportSection" ADD CONSTRAINT "OperatingReportSection_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "OperatingReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingReportEvidence" ADD CONSTRAINT "OperatingReportEvidence_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "OperatingReportSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingReportEvidence" ADD CONSTRAINT "OperatingReportEvidence_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingReportEvidence" ADD CONSTRAINT "OperatingReportEvidence_graphNodeId_fkey" FOREIGN KEY ("graphNodeId") REFERENCES "GraphNode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatingReportEvidence" ADD CONSTRAINT "OperatingReportEvidence_graphEdgeId_fkey" FOREIGN KEY ("graphEdgeId") REFERENCES "GraphEdge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceAlert" ADD CONSTRAINT "IntelligenceAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceAlertEvidence" ADD CONSTRAINT "IntelligenceAlertEvidence_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "IntelligenceAlert"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceAlertEvidence" ADD CONSTRAINT "IntelligenceAlertEvidence_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceAlertEvidence" ADD CONSTRAINT "IntelligenceAlertEvidence_graphNodeId_fkey" FOREIGN KEY ("graphNodeId") REFERENCES "GraphNode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceAlertEvidence" ADD CONSTRAINT "IntelligenceAlertEvidence_graphEdgeId_fkey" FOREIGN KEY ("graphEdgeId") REFERENCES "GraphEdge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertFeedback" ADD CONSTRAINT "AlertFeedback_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "IntelligenceAlert"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertFeedback" ADD CONSTRAINT "AlertFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiskScore" ADD CONSTRAINT "RiskScore_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
