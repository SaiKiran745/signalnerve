import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser, SourceType, StoredEmbedding } from "@/types/company-brain";
import { getEmbeddingProvider } from "@/server/ai/embedding-provider";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { requireScope } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { GitHubIntegrationAdapter } from "@/server/integrations/github-adapter";
import { getIntegrationAdapter, listRegisteredAdapters } from "@/server/integrations/registry";
import {
  getConnection,
  markConnectionSynced,
  replaceChunksForArtifacts,
  replaceEmbeddingsForChunks,
  upsertArtifacts,
} from "@/server/memory/store";
import { chunkArtifact } from "./chunking";

export type IngestionSummary = {
  sourceType: SourceType;
  artifactCount: number;
  chunkCount: number;
  embeddingCount: number;
  syncedAt: string;
};

export async function syncSource(params: {
  user: AuthenticatedUser;
  sourceType: SourceType;
}): Promise<IngestionSummary> {
  requireScope(params.user, "sources:write");

  const connection = await getConnection(params.user, params.sourceType);
  const githubConfig =
    connection.sourceType === "GITHUB"
      ? {
          ...connection.metadata,
          token:
            typeof connection.metadata.token === "string" &&
            connection.metadata.token !== "[redacted]"
              ? connection.metadata.token
              : process.env.GITHUB_SYNC_TOKEN,
          repositories:
            Array.isArray(connection.metadata.repositories) &&
            connection.metadata.repositories.every((item) => typeof item === "string")
              ? (connection.metadata.repositories as string[])
              : process.env.GITHUB_SYNC_REPOSITORIES?.split(",")
                  .map((item) => item.trim())
                  .filter(Boolean),
          apiBaseUrl:
            typeof connection.metadata.apiBaseUrl === "string"
              ? connection.metadata.apiBaseUrl
              : process.env.GITHUB_API_BASE_URL,
        }
      : connection.metadata;
  const adapter =
    params.sourceType === "GITHUB" && githubConfig.token
      ? new GitHubIntegrationAdapter()
      : getIntegrationAdapter(params.sourceType);

  await recordAuditEvent(params.user, {
    action: "SOURCE_SYNC_REQUESTED",
    subjectType: "SourceConnection",
    subjectId: connection.id,
    metadata: {
      sourceType: params.sourceType,
    },
  });

  let syncResult;
  try {
    syncResult = await adapter.sync({
      id: connection.id,
      organizationId: connection.organizationId,
      sourceType: connection.sourceType,
      displayName: connection.displayName,
      config: githubConfig,
    });
  } catch (error) {
    if (process.env.MEMORY_REPOSITORY !== "file" && process.env.DATABASE_URL) {
      await prisma.sourceConnection.updateMany({
        where: { id: connection.id, organizationId: params.user.organizationId },
        data: {
          status: "ERROR",
          config: {
            ...githubConfig,
            token: githubConfig.token,
            lastError: error instanceof Error ? error.message : "Unknown sync error",
          } as Prisma.InputJsonObject,
        },
      });
    }
    await recordAuditEvent(params.user, {
      action: "SOURCE_SYNC_REQUESTED",
      subjectType: "SourceConnection",
      subjectId: connection.id,
      metadata: {
        sourceType: params.sourceType,
        error: error instanceof Error ? error.message : "Unknown sync error",
      },
    });
    throw error;
  }
  const artifacts = uniqueArtifacts(
    syncResult.artifacts.map((artifact) => ({
      ...artifact,
      confidence: "high" as const,
    })),
  );
  const chunks = artifacts.flatMap((artifact) => chunkArtifact(artifact));
  const embeddingProvider = getEmbeddingProvider();
  const embeddings: StoredEmbedding[] = [];

  for (const chunk of chunks) {
    embeddings.push({
      id: `embedding_${chunk.id}`,
      organizationId: chunk.organizationId,
      chunkId: chunk.id,
      provider: embeddingProvider.name,
      model: embeddingProvider.model,
      dimensions: embeddingProvider.dimensions,
      vector: await embeddingProvider.embed(chunk.content),
      createdAt: new Date().toISOString(),
    });
  }

  await upsertArtifacts(artifacts);
  await replaceChunksForArtifacts(
    chunks,
    artifacts.map((artifact) => artifact.id),
  );
  await replaceEmbeddingsForChunks(
    embeddings,
    chunks.map((chunk) => chunk.id),
  );
  await markConnectionSynced(params.user, params.sourceType);

  await recordAuditEvent(params.user, {
    action: "ARTIFACT_INGESTED",
    subjectType: "SourceConnection",
    subjectId: connection.id,
    metadata: {
      sourceType: params.sourceType,
      artifactCount: artifacts.length,
      chunkCount: chunks.length,
      embeddingCount: embeddings.length,
    },
  });

  return {
    sourceType: params.sourceType,
    artifactCount: artifacts.length,
    chunkCount: chunks.length,
    embeddingCount: embeddings.length,
    syncedAt: new Date().toISOString(),
  };
}

function uniqueArtifacts<T extends { id: string }>(artifacts: T[]): T[] {
  const byId = new Map<string, T>();

  for (const artifact of artifacts) {
    byId.set(artifact.id, artifact);
  }

  return Array.from(byId.values());
}

export async function syncAllSources(user: AuthenticatedUser): Promise<IngestionSummary[]> {
  const summaries: IngestionSummary[] = [];

  for (const sourceType of listRegisteredAdapters()) {
    summaries.push(await syncSource({ user, sourceType }));
  }

  return summaries;
}
