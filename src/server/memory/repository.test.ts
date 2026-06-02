import path from "node:path";
import { describe, expect, it } from "vitest";
import type {
  AuthenticatedUser,
  MemoryChunk,
  SourceArtifact,
  StoredEmbedding,
} from "@/types/company-brain";
import { getPlaceholderSession } from "@/server/auth/session";
import { createFileMemoryRepository } from "./store";

describe("memory repository persistence", () => {
  it("persists artifacts, chunks, embeddings, and queries across repository instances", async () => {
    process.env.MEMORY_REPOSITORY = "file";
    const filePath = path.join("/tmp", `company-brain-memory-${Date.now()}.json`);
    const user = getPlaceholderSession();
    const firstRepository = createFileMemoryRepository(filePath);
    await firstRepository.ensureBootstrap(user);
    const artifact: SourceArtifact = {
      id: "artifact_persisted",
      organizationId: user.organizationId,
      sourceConnectionId: "connection_slack",
      sourceType: "SLACK",
      externalId: "slack-persisted",
      title: "Persistent artifact",
      body: "A durable artifact used by repository tests.",
      author: "Test",
      createdAt: "2026-05-31T00:00:00.000Z",
      updatedAt: "2026-05-31T00:00:00.000Z",
      url: "slack://test",
      kind: "MESSAGE",
      metadata: {},
      permissions: {
        visibility: "organization",
        allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
        allowedUserIds: [],
      },
      ingestionStatus: "ingested",
      confidence: "high",
    };
    const chunk: MemoryChunk = {
      id: "chunk_persisted",
      organizationId: user.organizationId,
      artifactId: artifact.id,
      sequence: 0,
      content: artifact.body,
      tokenCount: 8,
      startOffset: 0,
      endOffset: artifact.body.length,
      metadata: {},
    };
    const embedding: StoredEmbedding = {
      id: "embedding_persisted",
      organizationId: user.organizationId,
      chunkId: chunk.id,
      provider: "mock",
      model: "test",
      dimensions: 3,
      vector: [1, 0, 0],
      createdAt: "2026-05-31T00:00:00.000Z",
    };

    await firstRepository.upsertArtifacts([artifact]);
    await firstRepository.replaceChunksForArtifacts([chunk], [artifact.id]);
    await firstRepository.replaceEmbeddingsForChunks([embedding], [chunk.id]);

    const secondRepository = createFileMemoryRepository(filePath);
    await expect(secondRepository.listArtifactsForUser(user)).resolves.toHaveLength(1);
    await expect(secondRepository.listChunks(user.organizationId)).resolves.toHaveLength(1);
    await expect(secondRepository.listEmbeddings(user.organizationId)).resolves.toHaveLength(1);
  });

  it("prevents cross-organization artifact leakage", async () => {
    process.env.MEMORY_REPOSITORY = "file";
    const filePath = path.join("/tmp", `company-brain-memory-org-${Date.now()}.json`);
    const firstOrg = getPlaceholderSession();
    const secondOrg: AuthenticatedUser = {
      ...firstOrg,
      id: "second-user",
      organizationId: "second-org",
      email: "second@example.com",
    };
    const repository = createFileMemoryRepository(filePath);
    await repository.ensureBootstrap(firstOrg);
    await repository.ensureBootstrap(secondOrg);
    await repository.upsertArtifacts([
      {
        ...testArtifact(firstOrg.organizationId, "first"),
        sourceConnectionId: "connection_github",
        sourceType: "GITHUB",
        externalId: "acme/app#1",
        url: "https://github.com/acme/app/issues/1",
      },
      {
        ...testArtifact(secondOrg.organizationId, "second"),
        sourceConnectionId: "connection_github",
        sourceType: "GITHUB",
        externalId: "acme/app#2",
        url: "https://github.com/acme/app/issues/2",
      },
    ]);

    await expect(repository.listArtifactsForUser(firstOrg)).resolves.toHaveLength(1);
    await expect(repository.listArtifactsForUser(secondOrg)).resolves.toHaveLength(1);
    await expect(
      repository.getArtifactForUser(firstOrg, "artifact_second"),
    ).resolves.toBeUndefined();
  });
});

function testArtifact(organizationId: string, suffix: string): SourceArtifact {
  return {
    id: `artifact_${suffix}`,
    organizationId,
    sourceConnectionId: "connection_slack",
    sourceType: "SLACK",
    externalId: `slack-${suffix}`,
    title: `Artifact ${suffix}`,
    body: `A scoped artifact for ${organizationId}.`,
    author: "Test",
    createdAt: "2026-05-31T00:00:00.000Z",
    updatedAt: "2026-05-31T00:00:00.000Z",
    url: "slack://test",
    kind: "MESSAGE",
    metadata: {},
    permissions: {
      visibility: "organization",
      allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
      allowedUserIds: [],
    },
    ingestionStatus: "ingested",
    confidence: "high",
  };
}
