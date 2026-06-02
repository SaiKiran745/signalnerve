import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import type {
  GraphEdge,
  GraphEdgeType,
  GraphEvidence,
  GraphNode,
  GraphNodeType,
  GraphSnapshot,
} from "@/types/company-brain";
import { prisma } from "@/server/db/prisma";

export interface GraphRepository {
  upsertNode(node: GraphNode): Promise<GraphNode>;
  upsertEdge(edge: GraphEdge): Promise<GraphEdge>;
  addEvidence(evidence: GraphEvidence): Promise<GraphEvidence>;
  listGraph(organizationId: string): Promise<GraphSnapshot>;
  getNode(organizationId: string, nodeId: string): Promise<GraphNode | undefined>;
  reset(organizationId: string): Promise<void>;
}

type GraphState = GraphSnapshot;

class FileGraphRepository implements GraphRepository {
  constructor(private readonly filePath: string) {}

  async upsertNode(node: GraphNode): Promise<GraphNode> {
    const graph = await this.read();
    const existingIndex = graph.nodes.findIndex(
      (item) =>
        item.organizationId === node.organizationId &&
        item.type === node.type &&
        item.key === node.key,
    );

    if (existingIndex >= 0) {
      graph.nodes[existingIndex] = {
        ...graph.nodes[existingIndex],
        confidence: Math.max(graph.nodes[existingIndex]?.confidence ?? 0, node.confidence),
        metadata: { ...graph.nodes[existingIndex]?.metadata, ...node.metadata },
        updatedAt: new Date().toISOString(),
      };
      await this.write(graph);
      return graph.nodes[existingIndex] as GraphNode;
    }

    graph.nodes.push(node);
    await this.write(graph);
    return node;
  }

  async upsertEdge(edge: GraphEdge): Promise<GraphEdge> {
    const graph = await this.read();
    const existingIndex = graph.edges.findIndex(
      (item) =>
        item.organizationId === edge.organizationId &&
        item.type === edge.type &&
        item.sourceNodeId === edge.sourceNodeId &&
        item.targetNodeId === edge.targetNodeId,
    );

    if (existingIndex >= 0) {
      graph.edges[existingIndex] = {
        ...graph.edges[existingIndex],
        confidence: Math.max(graph.edges[existingIndex]?.confidence ?? 0, edge.confidence),
        metadata: { ...graph.edges[existingIndex]?.metadata, ...edge.metadata },
        updatedAt: new Date().toISOString(),
      };
      await this.write(graph);
      return graph.edges[existingIndex] as GraphEdge;
    }

    graph.edges.push(edge);
    await this.write(graph);
    return edge;
  }

  async addEvidence(evidence: GraphEvidence): Promise<GraphEvidence> {
    const graph = await this.read();
    const exists = graph.evidence.some(
      (item) =>
        item.organizationId === evidence.organizationId &&
        item.sourceArtifactId === evidence.sourceArtifactId &&
        item.nodeId === evidence.nodeId &&
        item.edgeId === evidence.edgeId &&
        item.quote === evidence.quote,
    );

    if (!exists) {
      graph.evidence.push(evidence);
      await this.write(graph);
    }

    return evidence;
  }

  async listGraph(organizationId: string): Promise<GraphSnapshot> {
    const graph = await this.read();

    return {
      nodes: graph.nodes.filter((node) => node.organizationId === organizationId),
      edges: graph.edges.filter((edge) => edge.organizationId === organizationId),
      evidence: graph.evidence.filter((evidence) => evidence.organizationId === organizationId),
    };
  }

  async getNode(organizationId: string, nodeId: string): Promise<GraphNode | undefined> {
    return (await this.listGraph(organizationId)).nodes.find((node) => node.id === nodeId);
  }

  async reset(organizationId: string): Promise<void> {
    const graph = await this.read();
    graph.nodes = graph.nodes.filter((node) => node.organizationId !== organizationId);
    graph.edges = graph.edges.filter((edge) => edge.organizationId !== organizationId);
    graph.evidence = graph.evidence.filter(
      (evidence) => evidence.organizationId !== organizationId,
    );
    await this.write(graph);
  }

  private async read(): Promise<GraphState> {
    if (!fs.existsSync(this.filePath)) {
      return { nodes: [], edges: [], evidence: [] };
    }

    return JSON.parse(await fs.promises.readFile(this.filePath, "utf8")) as GraphState;
  }

  private async write(graph: GraphState): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.promises.writeFile(this.filePath, JSON.stringify(graph, null, 2));
  }
}

class PrismaGraphRepository implements GraphRepository {
  async upsertNode(node: GraphNode): Promise<GraphNode> {
    const stored = await prisma.graphNode.upsert({
      where: {
        organizationId_type_key: {
          organizationId: node.organizationId,
          type: node.type,
          key: node.key,
        },
      },
      update: {
        name: node.name,
        confidence: node.confidence,
        correctionStatus: node.correctionStatus,
        metadata: node.metadata as Prisma.InputJsonValue,
      },
      create: {
        id: node.id,
        organizationId: node.organizationId,
        type: node.type,
        key: node.key,
        name: node.name,
        sourceArtifactId: node.sourceArtifactId,
        evidenceQuote: node.evidenceQuote,
        confidence: node.confidence,
        correctionStatus: node.correctionStatus,
        metadata: node.metadata as Prisma.InputJsonValue,
      },
    });

    return mapNode(stored);
  }

  async upsertEdge(edge: GraphEdge): Promise<GraphEdge> {
    const stored = await prisma.graphEdge.upsert({
      where: {
        organizationId_type_sourceNodeId_targetNodeId: {
          organizationId: edge.organizationId,
          type: edge.type,
          sourceNodeId: edge.sourceNodeId,
          targetNodeId: edge.targetNodeId,
        },
      },
      update: {
        confidence: edge.confidence,
        correctionStatus: edge.correctionStatus,
        metadata: edge.metadata as Prisma.InputJsonValue,
      },
      create: {
        id: edge.id,
        organizationId: edge.organizationId,
        type: edge.type,
        sourceNodeId: edge.sourceNodeId,
        targetNodeId: edge.targetNodeId,
        sourceArtifactId: edge.sourceArtifactId,
        evidenceQuote: edge.evidenceQuote,
        confidence: edge.confidence,
        correctionStatus: edge.correctionStatus,
        metadata: edge.metadata as Prisma.InputJsonValue,
      },
    });

    return mapEdge(stored);
  }

  async addEvidence(evidence: GraphEvidence): Promise<GraphEvidence> {
    const stored = await prisma.graphEvidence.upsert({
      where: { id: evidence.id },
      update: {
        confidence: evidence.confidence,
        metadata: evidence.metadata as Prisma.InputJsonValue,
      },
      create: {
        id: evidence.id,
        organizationId: evidence.organizationId,
        sourceArtifactId: evidence.sourceArtifactId,
        nodeId: evidence.nodeId,
        edgeId: evidence.edgeId,
        quote: evidence.quote,
        confidence: evidence.confidence,
        metadata: evidence.metadata as Prisma.InputJsonValue,
      },
    });

    return mapEvidence(stored);
  }

  async listGraph(organizationId: string): Promise<GraphSnapshot> {
    const [nodes, edges, evidence] = await Promise.all([
      prisma.graphNode.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
      prisma.graphEdge.findMany({ where: { organizationId }, orderBy: { type: "asc" } }),
      prisma.graphEvidence.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" } }),
    ]);

    return {
      nodes: nodes.map(mapNode),
      edges: edges.map(mapEdge),
      evidence: evidence.map(mapEvidence),
    };
  }

  async getNode(organizationId: string, nodeId: string): Promise<GraphNode | undefined> {
    const node = await prisma.graphNode.findFirst({
      where: { id: nodeId, organizationId },
    });

    return node ? mapNode(node) : undefined;
  }

  async reset(organizationId: string): Promise<void> {
    await prisma.graphEvidence.deleteMany({ where: { organizationId } });
    await prisma.graphEdge.deleteMany({ where: { organizationId } });
    await prisma.graphNode.deleteMany({ where: { organizationId } });
  }
}

const globalForGraph = globalThis as unknown as {
  companyBrainGraphRepository?: GraphRepository;
};

export function createFileGraphRepository(filePath: string): GraphRepository {
  return new FileGraphRepository(filePath);
}

export function setGraphRepository(repository: GraphRepository): void {
  globalForGraph.companyBrainGraphRepository = repository;
}

export function getGraphRepository(): GraphRepository {
  if (!globalForGraph.companyBrainGraphRepository) {
    const repositoryMode = process.env.MEMORY_REPOSITORY ?? "prisma";
    globalForGraph.companyBrainGraphRepository =
      repositoryMode === "file"
        ? new FileGraphRepository(
            process.env.GRAPH_FILE_PATH ?? path.join(process.cwd(), ".data", "graph.json"),
          )
        : new PrismaGraphRepository();
  }

  return globalForGraph.companyBrainGraphRepository;
}

export function nodeKey(type: GraphNodeType, name: string): string {
  return `${type}:${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

export function graphId(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join(":")).digest("hex").slice(0, 24);
}

export function buildNode(params: {
  organizationId: string;
  type: GraphNodeType;
  name: string;
  sourceArtifactId: string;
  evidenceQuote: string;
  confidence?: number;
  metadata?: Record<string, unknown>;
}): GraphNode {
  const key = nodeKey(params.type, params.name);
  const now = new Date().toISOString();

  return {
    id: graphId("node", params.organizationId, key),
    organizationId: params.organizationId,
    type: params.type,
    key,
    name: params.name,
    sourceArtifactId: params.sourceArtifactId,
    evidenceQuote: params.evidenceQuote,
    confidence: params.confidence ?? 0.86,
    correctionStatus: params.confidence && params.confidence < 0.7 ? "needs_review" : "confirmed",
    metadata: params.metadata ?? {},
    createdAt: now,
    updatedAt: now,
  };
}

export function buildEdge(params: {
  organizationId: string;
  type: GraphEdgeType;
  sourceNodeId: string;
  targetNodeId: string;
  sourceArtifactId: string;
  evidenceQuote: string;
  confidence?: number;
  metadata?: Record<string, unknown>;
}): GraphEdge {
  const now = new Date().toISOString();

  return {
    id: graphId(
      "edge",
      params.organizationId,
      params.type,
      params.sourceNodeId,
      params.targetNodeId,
    ),
    organizationId: params.organizationId,
    type: params.type,
    sourceNodeId: params.sourceNodeId,
    targetNodeId: params.targetNodeId,
    sourceArtifactId: params.sourceArtifactId,
    evidenceQuote: params.evidenceQuote,
    confidence: params.confidence ?? 0.84,
    correctionStatus: params.confidence && params.confidence < 0.7 ? "needs_review" : "confirmed",
    metadata: params.metadata ?? {},
    createdAt: now,
    updatedAt: now,
  };
}

export function buildEvidence(params: {
  organizationId: string;
  sourceArtifactId: string;
  nodeId?: string;
  edgeId?: string;
  quote: string;
  confidence: number;
  metadata?: Record<string, unknown>;
}): GraphEvidence {
  return {
    id: graphId(
      "evidence",
      params.organizationId,
      params.sourceArtifactId,
      params.nodeId ?? "",
      params.edgeId ?? "",
      params.quote,
    ),
    organizationId: params.organizationId,
    sourceArtifactId: params.sourceArtifactId,
    nodeId: params.nodeId,
    edgeId: params.edgeId,
    quote: params.quote,
    confidence: params.confidence,
    metadata: params.metadata ?? {},
    createdAt: new Date().toISOString(),
  };
}

function mapNode(node: {
  id: string;
  organizationId: string;
  type: GraphNodeType;
  key: string;
  name: string;
  sourceArtifactId: string;
  evidenceQuote: string;
  confidence: number;
  correctionStatus: "confirmed" | "dismissed" | "needs_review";
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}): GraphNode {
  return {
    ...node,
    metadata: jsonObject(node.metadata),
    createdAt: node.createdAt.toISOString(),
    updatedAt: node.updatedAt.toISOString(),
  };
}

function mapEdge(edge: {
  id: string;
  organizationId: string;
  type: GraphEdgeType;
  sourceNodeId: string;
  targetNodeId: string;
  sourceArtifactId: string;
  evidenceQuote: string;
  confidence: number;
  correctionStatus: "confirmed" | "dismissed" | "needs_review";
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}): GraphEdge {
  return {
    ...edge,
    metadata: jsonObject(edge.metadata),
    createdAt: edge.createdAt.toISOString(),
    updatedAt: edge.updatedAt.toISOString(),
  };
}

function mapEvidence(evidence: {
  id: string;
  organizationId: string;
  sourceArtifactId: string;
  nodeId: string | null;
  edgeId: string | null;
  quote: string;
  confidence: number;
  metadata: unknown;
  createdAt: Date;
}): GraphEvidence {
  return {
    id: evidence.id,
    organizationId: evidence.organizationId,
    sourceArtifactId: evidence.sourceArtifactId,
    nodeId: evidence.nodeId ?? undefined,
    edgeId: evidence.edgeId ?? undefined,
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
