import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import type {
  ArtifactCitation,
  AuthenticatedUser,
  MemoryChunk,
  MemoryQueryResult,
  QueryEvidence,
  SourceArtifact,
  SourceConnectionStatus,
  SourceConnectionView,
  SourceType,
  StoredEmbedding,
} from "@/types/company-brain";
import { can } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";

type MemoryState = {
  connections: SourceConnectionView[];
  artifacts: SourceArtifact[];
  chunks: MemoryChunk[];
  embeddings: StoredEmbedding[];
  queries: MemoryQueryResult[];
};

export interface MemoryRepository {
  ensureBootstrap(user: AuthenticatedUser): Promise<void>;
  listConnections(organizationId: string): Promise<SourceConnectionView[]>;
  getConnection(organizationId: string, sourceType: SourceType): Promise<SourceConnectionView>;
  markConnectionSynced(organizationId: string, sourceType: SourceType): Promise<void>;
  upsertArtifacts(artifacts: SourceArtifact[]): Promise<void>;
  replaceChunksForArtifacts(chunks: MemoryChunk[], artifactIds: string[]): Promise<void>;
  replaceEmbeddingsForChunks(embeddings: StoredEmbedding[], chunkIds: string[]): Promise<void>;
  listArtifactsForUser(user: AuthenticatedUser): Promise<SourceArtifact[]>;
  getArtifactForUser(
    user: AuthenticatedUser,
    artifactId: string,
  ): Promise<SourceArtifact | undefined>;
  listChunksForArtifact(artifactId: string): Promise<MemoryChunk[]>;
  listChunks(organizationId: string): Promise<MemoryChunk[]>;
  listEmbeddings(organizationId: string): Promise<StoredEmbedding[]>;
  recordQuery(user: AuthenticatedUser, result: MemoryQueryResult): Promise<void>;
  reset(organizationId: string): Promise<void>;
}

const sourceLabels: Record<SourceType, string> = {
  SLACK: "Slack Demo Workspace",
  GITHUB: "GitHub Demo Repository",
  LINEAR: "Linear Demo Team",
  JIRA: "Jira Demo Project",
  NOTION: "Notion Demo Workspace",
  MEETING_TRANSCRIPT: "Meeting Transcript Uploads",
};

class FileMemoryRepository implements MemoryRepository {
  constructor(private readonly filePath: string) {}

  async ensureBootstrap(user: AuthenticatedUser): Promise<void> {
    const memory = await this.read();
    const existingConnectionIds = new Set(memory.connections.map((connection) => connection.id));

    for (const [sourceType, displayName] of Object.entries(sourceLabels)) {
      const id = `connection_${sourceType.toLowerCase()}`;

      if (!existingConnectionIds.has(id)) {
        memory.connections.push({
          id,
          organizationId: user.organizationId,
          sourceType: sourceType as SourceType,
          displayName,
          status: "DISCONNECTED",
          artifactCount: 0,
          metadata: { mode: "demo" },
        });
      }
    }

    await this.write(memory);
  }

  async listConnections(organizationId: string): Promise<SourceConnectionView[]> {
    const memory = await this.read();

    return memory.connections
      .filter((connection) => connection.organizationId === organizationId)
      .map((connection) => ({
        ...connection,
        artifactCount: memory.artifacts.filter(
          (artifact) => artifact.sourceConnectionId === connection.id,
        ).length,
        integrationMode: fileIntegrationMode(connection.metadata),
        lastError:
          typeof connection.metadata.lastError === "string" ? connection.metadata.lastError : "",
      }));
  }

  async getConnection(
    organizationId: string,
    sourceType: SourceType,
  ): Promise<SourceConnectionView> {
    const memory = await this.read();
    const connection = memory.connections.find(
      (item) => item.organizationId === organizationId && item.sourceType === sourceType,
    );

    if (!connection) {
      throw new Error(`Unknown source connection: ${sourceType}`);
    }

    return {
      ...connection,
      integrationMode: fileIntegrationMode(connection.metadata),
      lastError:
        typeof connection.metadata.lastError === "string" ? connection.metadata.lastError : "",
    };
  }

  async markConnectionSynced(organizationId: string, sourceType: SourceType): Promise<void> {
    const memory = await this.read();
    const connection = memory.connections.find(
      (item) => item.organizationId === organizationId && item.sourceType === sourceType,
    );

    if (!connection) {
      throw new Error(`Unknown source connection: ${sourceType}`);
    }

    connection.status = "ACTIVE";
    connection.lastSyncedAt = new Date().toISOString();
    await this.write(memory);
  }

  async upsertArtifacts(artifacts: SourceArtifact[]): Promise<void> {
    const memory = await this.read();

    for (const artifact of artifacts) {
      const storedArtifact = {
        ...artifact,
        ingestionStatus: "ingested" as const,
        syncedAt: new Date().toISOString(),
      };
      const existingIndex = memory.artifacts.findIndex(
        (item) =>
          item.organizationId === artifact.organizationId &&
          item.sourceType === artifact.sourceType &&
          item.externalId === artifact.externalId,
      );

      if (existingIndex >= 0) {
        memory.artifacts[existingIndex] = storedArtifact;
      } else {
        memory.artifacts.push(storedArtifact);
      }
    }

    await this.write(memory);
  }

  async replaceChunksForArtifacts(chunks: MemoryChunk[], artifactIds: string[]): Promise<void> {
    const memory = await this.read();
    memory.chunks = memory.chunks.filter((chunk) => !artifactIds.includes(chunk.artifactId));
    memory.chunks.push(...chunks);
    await this.write(memory);
  }

  async replaceEmbeddingsForChunks(
    embeddings: StoredEmbedding[],
    chunkIds: string[],
  ): Promise<void> {
    const memory = await this.read();
    memory.embeddings = memory.embeddings.filter(
      (embedding) => !chunkIds.includes(embedding.chunkId),
    );
    memory.embeddings.push(...embeddings);
    await this.write(memory);
  }

  async listArtifactsForUser(user: AuthenticatedUser): Promise<SourceArtifact[]> {
    const memory = await this.read();

    if (!can(user, "memory:read")) {
      return [];
    }

    return memory.artifacts
      .filter((artifact) => canReadArtifact(user, artifact))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  async getArtifactForUser(
    user: AuthenticatedUser,
    artifactId: string,
  ): Promise<SourceArtifact | undefined> {
    return (await this.listArtifactsForUser(user)).find((artifact) => artifact.id === artifactId);
  }

  async listChunksForArtifact(artifactId: string): Promise<MemoryChunk[]> {
    const memory = await this.read();

    return memory.chunks
      .filter((chunk) => chunk.artifactId === artifactId)
      .sort((left, right) => left.sequence - right.sequence);
  }

  async listChunks(organizationId: string): Promise<MemoryChunk[]> {
    const memory = await this.read();
    return memory.chunks.filter((chunk) => chunk.organizationId === organizationId);
  }

  async listEmbeddings(organizationId: string): Promise<StoredEmbedding[]> {
    const memory = await this.read();
    return memory.embeddings.filter((embedding) => embedding.organizationId === organizationId);
  }

  async recordQuery(_user: AuthenticatedUser, result: MemoryQueryResult): Promise<void> {
    const memory = await this.read();
    memory.queries.push(result);
    await this.write(memory);
  }

  async reset(organizationId: string): Promise<void> {
    const memory = await this.read();
    memory.artifacts = memory.artifacts.filter(
      (artifact) => artifact.organizationId !== organizationId,
    );
    memory.chunks = memory.chunks.filter((chunk) => chunk.organizationId !== organizationId);
    memory.embeddings = memory.embeddings.filter(
      (embedding) => embedding.organizationId !== organizationId,
    );
    memory.queries = memory.queries.filter((query) =>
      query.retrievedEvidence.some(
        (evidence) => evidence.artifact.organizationId !== organizationId,
      ),
    );
    memory.connections = memory.connections.map((connection) =>
      connection.organizationId === organizationId
        ? {
            ...connection,
            status: "DISCONNECTED",
            lastSyncedAt: undefined,
            artifactCount: 0,
          }
        : connection,
    );
    await this.write(memory);
  }

  private async read(): Promise<MemoryState> {
    if (!fs.existsSync(this.filePath)) {
      return createInitialState(process.env.AUTH_PLACEHOLDER_ORG_ID ?? "local-org");
    }

    return JSON.parse(await fs.promises.readFile(this.filePath, "utf8")) as MemoryState;
  }

  private async write(memory: MemoryState): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.promises.writeFile(this.filePath, JSON.stringify(memory, null, 2));
  }
}

class PrismaMemoryRepository implements MemoryRepository {
  async ensureBootstrap(user: AuthenticatedUser): Promise<void> {
    await prisma.organization.upsert({
      where: { id: user.organizationId },
      update: {},
      create: {
        id: user.organizationId,
        name: "Local Demo Organization",
        slug: user.organizationId,
      },
    });

    await prisma.user.upsert({
      where: {
        organizationId_email: {
          organizationId: user.organizationId,
          email: user.email,
        },
      },
      update: {
        name: user.name,
        role: user.role,
      },
      create: {
        id: user.id,
        organizationId: user.organizationId,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });

    for (const [sourceType, displayName] of Object.entries(sourceLabels)) {
      await prisma.sourceConnection.upsert({
        where: {
          organizationId_provider_displayName: {
            organizationId: user.organizationId,
            provider: sourceType as SourceType,
            displayName,
          },
        },
        update: {},
        create: {
          id: `connection_${sourceType.toLowerCase()}`,
          organizationId: user.organizationId,
          provider: sourceType as SourceType,
          displayName,
          status: "DISCONNECTED",
          config:
            sourceType === "GITHUB" &&
            process.env.GITHUB_SYNC_TOKEN &&
            process.env.GITHUB_SYNC_REPOSITORIES
              ? { mode: "real-ready", repositories: process.env.GITHUB_SYNC_REPOSITORIES }
              : { mode: "demo" },
        },
      });
    }
  }

  async listConnections(organizationId: string): Promise<SourceConnectionView[]> {
    const connections = await prisma.sourceConnection.findMany({
      where: { organizationId },
      orderBy: { displayName: "asc" },
      include: {
        _count: {
          select: { artifacts: true },
        },
      },
    });

    return connections.map((connection) => ({
      id: connection.id,
      organizationId: connection.organizationId,
      sourceType: connection.provider as SourceType,
      displayName: connection.displayName,
      status: connection.status as SourceConnectionStatus,
      lastSyncedAt: connection.lastSyncedAt?.toISOString(),
      artifactCount: connection._count.artifacts,
      metadata: redactConnectionConfig(connection.config),
      integrationMode: integrationMode(connection.config),
      lastError: lastError(connection.config),
    }));
  }

  async getConnection(
    organizationId: string,
    sourceType: SourceType,
  ): Promise<SourceConnectionView> {
    const connection = await prisma.sourceConnection.findFirst({
      where: { organizationId, provider: sourceType },
      include: {
        _count: {
          select: { artifacts: true },
        },
      },
    });

    if (!connection) {
      throw new Error(`Unknown source connection: ${sourceType}`);
    }

    return {
      id: connection.id,
      organizationId: connection.organizationId,
      sourceType: connection.provider as SourceType,
      displayName: connection.displayName,
      status: connection.status as SourceConnectionStatus,
      lastSyncedAt: connection.lastSyncedAt?.toISOString(),
      artifactCount: connection._count.artifacts,
      metadata: jsonObject(connection.config),
      integrationMode: integrationMode(connection.config),
      lastError: lastError(connection.config),
    };
  }

  async markConnectionSynced(organizationId: string, sourceType: SourceType): Promise<void> {
    await prisma.sourceConnection.updateMany({
      where: { organizationId, provider: sourceType },
      data: {
        status: "ACTIVE",
        lastSyncedAt: new Date(),
      },
    });
  }

  async upsertArtifacts(artifacts: SourceArtifact[]): Promise<void> {
    for (const artifact of artifacts) {
      await prisma.sourceArtifact.upsert({
        where: {
          id: artifact.id,
        },
        update: artifactWriteData(artifact),
        create: {
          id: artifact.id,
          organizationId: artifact.organizationId,
          sourceConnectionId:
            artifact.sourceConnectionId ?? `connection_${artifact.sourceType.toLowerCase()}`,
          ...artifactWriteData(artifact),
        },
      });
    }
  }

  async replaceChunksForArtifacts(chunks: MemoryChunk[], artifactIds: string[]): Promise<void> {
    await prisma.artifactChunk.deleteMany({
      where: { sourceArtifactId: { in: artifactIds } },
    });

    if (chunks.length > 0) {
      await prisma.artifactChunk.createMany({
        data: chunks.map((chunk) => ({
          id: chunk.id,
          organizationId: chunk.organizationId,
          sourceArtifactId: chunk.artifactId,
          sequence: chunk.sequence,
          content: chunk.content,
          tokenCount: chunk.tokenCount,
          startOffset: chunk.startOffset,
          endOffset: chunk.endOffset,
          metadata: chunk.metadata as Prisma.InputJsonValue,
        })),
        skipDuplicates: true,
      });
    }
  }

  async replaceEmbeddingsForChunks(
    embeddings: StoredEmbedding[],
    chunkIds: string[],
  ): Promise<void> {
    await prisma.embeddingRecord.deleteMany({
      where: { artifactChunkId: { in: chunkIds } },
    });

    if (embeddings.length > 0) {
      await prisma.embeddingRecord.createMany({
        data: embeddings.map((embedding) => ({
          id: embedding.id,
          organizationId: embedding.organizationId,
          artifactChunkId: embedding.chunkId,
          provider: embedding.provider,
          model: embedding.model,
          dimensions: embedding.dimensions,
          vectorData: embedding.vector as Prisma.InputJsonValue,
        })),
        skipDuplicates: true,
      });
    }
  }

  async listArtifactsForUser(user: AuthenticatedUser): Promise<SourceArtifact[]> {
    if (!can(user, "memory:read")) {
      return [];
    }

    const artifacts = await prisma.sourceArtifact.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { sourceUpdatedAt: "desc" },
    });

    return artifacts.map(mapArtifact).filter((artifact) => canReadArtifact(user, artifact));
  }

  async getArtifactForUser(
    user: AuthenticatedUser,
    artifactId: string,
  ): Promise<SourceArtifact | undefined> {
    const artifact = await prisma.sourceArtifact.findFirst({
      where: { id: artifactId, organizationId: user.organizationId },
    });

    if (!artifact) {
      return undefined;
    }

    const mapped = mapArtifact(artifact);
    return canReadArtifact(user, mapped) ? mapped : undefined;
  }

  async listChunksForArtifact(artifactId: string): Promise<MemoryChunk[]> {
    const chunks = await prisma.artifactChunk.findMany({
      where: { sourceArtifactId: artifactId },
      orderBy: { sequence: "asc" },
    });

    return chunks.map(mapChunk);
  }

  async listChunks(organizationId: string): Promise<MemoryChunk[]> {
    const chunks = await prisma.artifactChunk.findMany({
      where: { organizationId },
      orderBy: { sequence: "asc" },
    });

    return chunks.map(mapChunk);
  }

  async listEmbeddings(organizationId: string): Promise<StoredEmbedding[]> {
    const embeddings = await prisma.embeddingRecord.findMany({
      where: { organizationId },
    });

    return embeddings.map((embedding) => ({
      id: embedding.id,
      organizationId: embedding.organizationId,
      chunkId: embedding.artifactChunkId,
      provider: embedding.provider,
      model: embedding.model,
      dimensions: embedding.dimensions,
      vector: jsonArray(embedding.vectorData),
      createdAt: embedding.createdAt.toISOString(),
    }));
  }

  async recordQuery(user: AuthenticatedUser, result: MemoryQueryResult): Promise<void> {
    const queryId = crypto.randomUUID();

    await prisma.query.create({
      data: {
        id: queryId,
        organizationId: user.organizationId,
        userId: user.id,
        question: result.question,
        result: {
          create: {
            answer: result.answer,
            citedArtifactIds: result.citations.map((citation) => citation.artifactId),
            citations: result.citations as Prisma.InputJsonValue,
            confidence: result.confidence,
            evidenceLabel: result.evidenceLabel,
            model: result.model,
            provider: result.provider,
          },
        },
      },
    });
  }

  async reset(organizationId: string): Promise<void> {
    await prisma.query.deleteMany({ where: { organizationId } });
    await prisma.embeddingRecord.deleteMany({ where: { organizationId } });
    await prisma.artifactChunk.deleteMany({ where: { organizationId } });
    await prisma.sourceArtifact.deleteMany({ where: { organizationId } });
    await prisma.graphEvidence.deleteMany({ where: { organizationId } });
    await prisma.graphEdge.deleteMany({ where: { organizationId } });
    await prisma.graphNode.deleteMany({ where: { organizationId } });
    await prisma.sourceConnection.updateMany({
      where: { organizationId },
      data: {
        status: "DISCONNECTED",
        lastSyncedAt: null,
      },
    });
  }
}

const globalForRepository = globalThis as unknown as {
  companyBrainMemoryRepository?: MemoryRepository;
};

export function createFileMemoryRepository(filePath: string): MemoryRepository {
  return new FileMemoryRepository(filePath);
}

export function setMemoryRepository(repository: MemoryRepository): void {
  globalForRepository.companyBrainMemoryRepository = repository;
}

export function getMemoryRepository(): MemoryRepository {
  if (!globalForRepository.companyBrainMemoryRepository) {
    const repositoryMode = process.env.MEMORY_REPOSITORY ?? "prisma";
    globalForRepository.companyBrainMemoryRepository =
      repositoryMode === "file"
        ? new FileMemoryRepository(
            process.env.MEMORY_FILE_PATH ?? path.join(process.cwd(), ".data", "memory.json"),
          )
        : new PrismaMemoryRepository();
  }

  return globalForRepository.companyBrainMemoryRepository;
}

export async function listConnections(user: AuthenticatedUser): Promise<SourceConnectionView[]> {
  const repository = getMemoryRepository();
  await repository.ensureBootstrap(user);
  return repository.listConnections(user.organizationId);
}

export async function getConnection(
  user: AuthenticatedUser,
  sourceType: SourceType,
): Promise<SourceConnectionView> {
  const repository = getMemoryRepository();
  await repository.ensureBootstrap(user);
  return repository.getConnection(user.organizationId, sourceType);
}

export async function markConnectionSynced(
  user: AuthenticatedUser,
  sourceType: SourceType,
): Promise<void> {
  await getMemoryRepository().markConnectionSynced(user.organizationId, sourceType);
}

export async function upsertArtifacts(artifacts: SourceArtifact[]): Promise<void> {
  await getMemoryRepository().upsertArtifacts(artifacts);
}

export async function replaceChunksForArtifacts(
  chunks: MemoryChunk[],
  artifactIds: string[],
): Promise<void> {
  await getMemoryRepository().replaceChunksForArtifacts(chunks, artifactIds);
}

export async function replaceEmbeddingsForChunks(
  embeddings: StoredEmbedding[],
  chunkIds: string[],
): Promise<void> {
  await getMemoryRepository().replaceEmbeddingsForChunks(embeddings, chunkIds);
}

export async function listArtifactsForUser(user: AuthenticatedUser): Promise<SourceArtifact[]> {
  await getMemoryRepository().ensureBootstrap(user);
  return getMemoryRepository().listArtifactsForUser(user);
}

export async function getArtifactForUser(
  user: AuthenticatedUser,
  artifactId: string,
): Promise<SourceArtifact | undefined> {
  await getMemoryRepository().ensureBootstrap(user);
  return getMemoryRepository().getArtifactForUser(user, artifactId);
}

export async function listChunksForArtifact(artifactId: string): Promise<MemoryChunk[]> {
  return getMemoryRepository().listChunksForArtifact(artifactId);
}

export async function listEmbeddings(organizationId: string): Promise<StoredEmbedding[]> {
  return getMemoryRepository().listEmbeddings(organizationId);
}

export async function listChunks(organizationId: string): Promise<MemoryChunk[]> {
  return getMemoryRepository().listChunks(organizationId);
}

export async function recordQueryResult(
  user: AuthenticatedUser,
  result: MemoryQueryResult,
): Promise<void> {
  await getMemoryRepository().recordQuery(user, result);
}

export async function resetMemoryStore(user: AuthenticatedUser): Promise<void> {
  const repository = getMemoryRepository();
  await repository.ensureBootstrap(user);
  await repository.reset(user.organizationId);
}

export function citationFromEvidence(params: {
  artifact: SourceArtifact;
  chunk: MemoryChunk;
  confidence: ArtifactCitation["confidence"];
}): ArtifactCitation {
  return {
    artifactId: params.artifact.id,
    chunkId: params.chunk.id,
    title: params.artifact.title,
    sourceType: params.artifact.sourceType,
    url: params.artifact.url,
    quote: cleanCitationQuote(params.chunk.content),
    confidence: params.confidence,
  };
}

function cleanCitationQuote(content: string): string {
  const cleaned = content
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[`*_>#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 24);
  const quote = sentences.slice(0, 2).join(" ") || cleaned;

  if (quote.length <= 260) {
    return quote;
  }

  const boundary = quote.slice(0, 260).lastIndexOf(" ");
  return `${quote.slice(0, boundary > 180 ? boundary : 257).trim()}...`;
}

function createInitialState(organizationId: string): MemoryState {
  return {
    connections: Object.entries(sourceLabels).map(([sourceType, displayName]) => ({
      id: `connection_${sourceType.toLowerCase()}`,
      organizationId,
      sourceType: sourceType as SourceType,
      displayName,
      status: "DISCONNECTED",
      artifactCount: 0,
      metadata: { mode: "demo" },
    })),
    artifacts: [],
    chunks: [],
    embeddings: [],
    queries: [],
  };
}

function canReadArtifact(user: AuthenticatedUser, artifact: SourceArtifact): boolean {
  if (artifact.organizationId !== user.organizationId) {
    return false;
  }

  if (artifact.permissions.visibility === "organization") {
    return true;
  }

  return (
    artifact.permissions.allowedUserIds.includes(user.id) ||
    artifact.permissions.allowedRoles.includes(user.role)
  );
}

type SourceArtifactWriteData = Omit<
  Prisma.SourceArtifactUncheckedCreateInput,
  "id" | "organizationId" | "sourceConnectionId"
>;

function artifactWriteData(artifact: SourceArtifact): SourceArtifactWriteData {
  return {
    sourceType: artifact.sourceType,
    kind: artifact.kind,
    title: artifact.title,
    body: artifact.body,
    sourceUri: artifact.url,
    url: artifact.url,
    externalId: artifact.externalId,
    author: artifact.author,
    sourceCreatedAt: new Date(artifact.createdAt),
    sourceUpdatedAt: new Date(artifact.updatedAt),
    occurredAt: new Date(artifact.createdAt),
    contentHash: crypto.createHash("sha1").update(artifact.body).digest("hex"),
    visibility: artifact.permissions.visibility,
    permissions: artifact.permissions as Prisma.InputJsonValue,
    ingestionStatus: "ingested",
    confidence: artifact.confidence,
    metadata: artifact.metadata as Prisma.InputJsonValue,
  };
}

function mapArtifact(artifact: Prisma.SourceArtifactGetPayload<object>): SourceArtifact {
  return {
    id: artifact.id,
    organizationId: artifact.organizationId,
    sourceConnectionId: artifact.sourceConnectionId,
    sourceType: artifact.sourceType as SourceType,
    externalId: artifact.externalId,
    title: artifact.title,
    body: artifact.body,
    author: artifact.author,
    createdAt: (
      artifact.sourceCreatedAt ??
      artifact.occurredAt ??
      artifact.ingestedAt
    ).toISOString(),
    updatedAt: (artifact.sourceUpdatedAt ?? artifact.updatedAt).toISOString(),
    url: artifact.url || artifact.sourceUri,
    kind: artifact.kind,
    metadata: jsonObject(artifact.metadata),
    permissions: {
      visibility: artifact.visibility === "restricted" ? "restricted" : "organization",
      allowedRoles: jsonObject(artifact.permissions)
        .allowedRoles as SourceArtifact["permissions"]["allowedRoles"],
      allowedUserIds:
        (jsonObject(artifact.permissions)
          .allowedUserIds as SourceArtifact["permissions"]["allowedUserIds"]) ?? [],
    },
    ingestionStatus:
      artifact.ingestionStatus === "failed"
        ? "failed"
        : artifact.ingestionStatus === "pending"
          ? "pending"
          : "ingested",
    confidence:
      artifact.confidence === "high" ||
      artifact.confidence === "medium" ||
      artifact.confidence === "low"
        ? artifact.confidence
        : "insufficient",
    syncedAt: artifact.ingestedAt.toISOString(),
  };
}

function mapChunk(chunk: Prisma.ArtifactChunkGetPayload<object>): MemoryChunk {
  return {
    id: chunk.id,
    organizationId: chunk.organizationId,
    artifactId: chunk.sourceArtifactId,
    sequence: chunk.sequence,
    content: chunk.content,
    tokenCount: chunk.tokenCount ?? 0,
    startOffset: chunk.startOffset,
    endOffset: chunk.endOffset,
    metadata: jsonObject(chunk.metadata),
  };
}

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function redactConnectionConfig(value: unknown): Record<string, unknown> {
  const config = jsonObject(value);
  return {
    ...config,
    token: config.token ? "[redacted]" : undefined,
    hasToken: Boolean(config.token || config.hasToken),
  };
}

function jsonArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === "number")
    : [];
}

function integrationMode(value: unknown): SourceConnectionView["integrationMode"] {
  const config = jsonObject(value);

  if (config.mode === "real") return "real";
  if (config.mode === "real-ready" || config.token) return "real-ready";
  return "demo";
}

function fileIntegrationMode(
  metadata: Record<string, unknown>,
): SourceConnectionView["integrationMode"] {
  if (metadata.mode === "real") return "real";
  if (metadata.mode === "real-ready" || metadata.token) return "real-ready";
  return "demo";
}

function lastError(value: unknown): string {
  const config = jsonObject(value);
  return typeof config.lastError === "string" ? config.lastError : "";
}

export type { QueryEvidence };
