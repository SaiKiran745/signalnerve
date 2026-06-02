-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER');

-- CreateEnum
CREATE TYPE "SourceProvider" AS ENUM ('GITHUB', 'SLACK', 'LINEAR', 'JIRA', 'NOTION', 'MEETING_TRANSCRIPT', 'DOC_UPLOAD', 'TRANSCRIPT_UPLOAD', 'SUPPORT_SYSTEM', 'MOCK');

-- CreateEnum
CREATE TYPE "SourceConnectionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ERROR', 'DISCONNECTED');

-- CreateEnum
CREATE TYPE "ArtifactKind" AS ENUM ('ISSUE', 'PULL_REQUEST', 'COMMIT', 'MESSAGE', 'DOCUMENT', 'MEETING_TRANSCRIPT', 'TICKET', 'CUSTOMER_INTERACTION', 'REPORT');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('AUTH_PLACEHOLDER_USED', 'SOURCE_CONNECTED', 'SOURCE_SYNC_REQUESTED', 'ARTIFACT_INGESTED', 'QUERY_CREATED', 'QUERY_ANSWERED', 'PERMISSION_CHECKED', 'GRAPH_EXTRACTION_REQUESTED', 'GRAPH_EXTRACTED', 'GRAPH_QUERY_CREATED', 'GRAPH_QUERY_ANSWERED', 'JOB_ENQUEUED', 'JOB_COMPLETED', 'JOB_FAILED');

-- CreateEnum
CREATE TYPE "GraphNodeType" AS ENUM ('Person', 'Team', 'Customer', 'Project', 'Decision', 'Task', 'Issue', 'FeatureRequest', 'Bug', 'Meeting', 'Document', 'CodeChange', 'Promise', 'Risk', 'FollowUp');

-- CreateEnum
CREATE TYPE "GraphEdgeType" AS ENUM ('PERSON_MENTIONED_IN_ARTIFACT', 'CUSTOMER_REQUESTED_FEATURE', 'MEETING_CREATED_DECISION', 'DECISION_CREATED_TASK', 'TASK_LINKED_TO_ISSUE', 'ISSUE_LINKED_TO_CODE_CHANGE', 'BUG_REPORTED_BY_CUSTOMER', 'PROMISE_MADE_TO_CUSTOMER', 'PROMISE_LINKED_TO_TASK', 'PROJECT_BLOCKED_BY_ISSUE', 'FEATURE_REQUEST_LINKED_TO_REVENUE', 'FOLLOWUP_REQUIRED_FOR_CUSTOMER');

-- CreateEnum
CREATE TYPE "CorrectionStatus" AS ENUM ('confirmed', 'dismissed', 'needs_review');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceConnection" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "provider" "SourceProvider" NOT NULL,
    "status" "SourceConnectionStatus" NOT NULL DEFAULT 'ACTIVE',
    "displayName" TEXT NOT NULL,
    "externalId" TEXT,
    "config" JSONB NOT NULL DEFAULT '{}',
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceArtifact" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sourceConnectionId" TEXT NOT NULL,
    "sourceType" "SourceProvider" NOT NULL DEFAULT 'MOCK',
    "kind" "ArtifactKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "sourceUri" TEXT NOT NULL,
    "url" TEXT NOT NULL DEFAULT '',
    "externalId" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "sourceCreatedAt" TIMESTAMP(3),
    "sourceUpdatedAt" TIMESTAMP(3),
    "contentHash" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'organization',
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "ingestionStatus" TEXT NOT NULL DEFAULT 'pending',
    "confidence" TEXT NOT NULL DEFAULT 'medium',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "occurredAt" TIMESTAMP(3),
    "ingestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArtifactChunk" (
    "id" TEXT NOT NULL,
    "sourceArtifactId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "tokenCount" INTEGER,
    "startOffset" INTEGER NOT NULL DEFAULT 0,
    "endOffset" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArtifactChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmbeddingRecord" (
    "id" TEXT NOT NULL,
    "artifactChunkId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL,
    "embedding" vector,
    "vectorData" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmbeddingRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Query" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "filters" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Query_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QueryResult" (
    "id" TEXT NOT NULL,
    "queryId" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "citedArtifactIds" TEXT[],
    "citations" JSONB NOT NULL DEFAULT '[]',
    "confidence" TEXT NOT NULL DEFAULT 'insufficient',
    "evidenceLabel" TEXT NOT NULL DEFAULT '',
    "model" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "latencyMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QueryResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" "AuditAction" NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GraphNode" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "GraphNodeType" NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sourceArtifactId" TEXT NOT NULL,
    "evidenceQuote" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "correctionStatus" "CorrectionStatus" NOT NULL DEFAULT 'needs_review',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GraphNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GraphEdge" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "GraphEdgeType" NOT NULL,
    "sourceNodeId" TEXT NOT NULL,
    "targetNodeId" TEXT NOT NULL,
    "sourceArtifactId" TEXT NOT NULL,
    "evidenceQuote" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "correctionStatus" "CorrectionStatus" NOT NULL DEFAULT 'needs_review',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GraphEdge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GraphEvidence" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sourceArtifactId" TEXT NOT NULL,
    "nodeId" TEXT,
    "edgeId" TEXT,
    "quote" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GraphEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "User_organizationId_email_key" ON "User"("organizationId", "email");

-- CreateIndex
CREATE INDEX "SourceConnection_organizationId_provider_idx" ON "SourceConnection"("organizationId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "SourceConnection_organizationId_provider_displayName_key" ON "SourceConnection"("organizationId", "provider", "displayName");

-- CreateIndex
CREATE INDEX "SourceArtifact_organizationId_sourceType_idx" ON "SourceArtifact"("organizationId", "sourceType");

-- CreateIndex
CREATE INDEX "SourceArtifact_organizationId_kind_idx" ON "SourceArtifact"("organizationId", "kind");

-- CreateIndex
CREATE INDEX "SourceArtifact_organizationId_occurredAt_idx" ON "SourceArtifact"("organizationId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "SourceArtifact_organizationId_sourceType_externalId_key" ON "SourceArtifact"("organizationId", "sourceType", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "SourceArtifact_sourceConnectionId_externalId_key" ON "SourceArtifact"("sourceConnectionId", "externalId");

-- CreateIndex
CREATE INDEX "ArtifactChunk_organizationId_idx" ON "ArtifactChunk"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ArtifactChunk_sourceArtifactId_sequence_key" ON "ArtifactChunk"("sourceArtifactId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "EmbeddingRecord_artifactChunkId_key" ON "EmbeddingRecord"("artifactChunkId");

-- CreateIndex
CREATE INDEX "EmbeddingRecord_organizationId_provider_model_idx" ON "EmbeddingRecord"("organizationId", "provider", "model");

-- CreateIndex
CREATE INDEX "Query_organizationId_createdAt_idx" ON "Query"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "QueryResult_queryId_key" ON "QueryResult"("queryId");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_action_idx" ON "AuditLog"("organizationId", "action");

-- CreateIndex
CREATE INDEX "GraphNode_organizationId_type_idx" ON "GraphNode"("organizationId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "GraphNode_organizationId_type_key_key" ON "GraphNode"("organizationId", "type", "key");

-- CreateIndex
CREATE INDEX "GraphEdge_organizationId_type_idx" ON "GraphEdge"("organizationId", "type");

-- CreateIndex
CREATE INDEX "GraphEdge_organizationId_sourceNodeId_idx" ON "GraphEdge"("organizationId", "sourceNodeId");

-- CreateIndex
CREATE INDEX "GraphEdge_organizationId_targetNodeId_idx" ON "GraphEdge"("organizationId", "targetNodeId");

-- CreateIndex
CREATE UNIQUE INDEX "GraphEdge_organizationId_type_sourceNodeId_targetNodeId_key" ON "GraphEdge"("organizationId", "type", "sourceNodeId", "targetNodeId");

-- CreateIndex
CREATE INDEX "GraphEvidence_organizationId_sourceArtifactId_idx" ON "GraphEvidence"("organizationId", "sourceArtifactId");

-- CreateIndex
CREATE INDEX "GraphEvidence_organizationId_nodeId_idx" ON "GraphEvidence"("organizationId", "nodeId");

-- CreateIndex
CREATE INDEX "GraphEvidence_organizationId_edgeId_idx" ON "GraphEvidence"("organizationId", "edgeId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceConnection" ADD CONSTRAINT "SourceConnection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceArtifact" ADD CONSTRAINT "SourceArtifact_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceArtifact" ADD CONSTRAINT "SourceArtifact_sourceConnectionId_fkey" FOREIGN KEY ("sourceConnectionId") REFERENCES "SourceConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtifactChunk" ADD CONSTRAINT "ArtifactChunk_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmbeddingRecord" ADD CONSTRAINT "EmbeddingRecord_artifactChunkId_fkey" FOREIGN KEY ("artifactChunkId") REFERENCES "ArtifactChunk"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Query" ADD CONSTRAINT "Query_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Query" ADD CONSTRAINT "Query_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueryResult" ADD CONSTRAINT "QueryResult_queryId_fkey" FOREIGN KEY ("queryId") REFERENCES "Query"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphNode" ADD CONSTRAINT "GraphNode_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphNode" ADD CONSTRAINT "GraphNode_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEdge" ADD CONSTRAINT "GraphEdge_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEdge" ADD CONSTRAINT "GraphEdge_sourceNodeId_fkey" FOREIGN KEY ("sourceNodeId") REFERENCES "GraphNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEdge" ADD CONSTRAINT "GraphEdge_targetNodeId_fkey" FOREIGN KEY ("targetNodeId") REFERENCES "GraphNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEdge" ADD CONSTRAINT "GraphEdge_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEvidence" ADD CONSTRAINT "GraphEvidence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEvidence" ADD CONSTRAINT "GraphEvidence_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "SourceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEvidence" ADD CONSTRAINT "GraphEvidence_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "GraphNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GraphEvidence" ADD CONSTRAINT "GraphEvidence_edgeId_fkey" FOREIGN KEY ("edgeId") REFERENCES "GraphEdge"("id") ON DELETE CASCADE ON UPDATE CASCADE;
