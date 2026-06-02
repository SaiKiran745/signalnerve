import type { AuthenticatedUser, MemoryQueryResult } from "@/types/company-brain";
import { recordAuditEvent } from "@/server/audit/audit-log";
import { listArtifactsForUser } from "@/server/memory/store";
import { extractOperationalGraph, getGraphSnapshot } from "./extraction-service";

export async function answerGraphQuestion(
  user: AuthenticatedUser,
  question: string,
): Promise<MemoryQueryResult | undefined> {
  const normalized = question.toLowerCase();
  let graph = await getGraphSnapshot(user);

  if (graph.nodes.length === 0) {
    await extractOperationalGraph(user);
    graph = await getGraphSnapshot(user);

    if (graph.nodes.length === 0) {
      return undefined;
    }
  }

  const artifacts = await listArtifactsForUser(user);
  const artifactById = new Map(artifacts.map((artifact) => [artifact.id, artifact]));

  await recordAuditEvent(user, {
    action: "GRAPH_QUERY_CREATED",
    subjectType: "Graph",
    metadata: { question },
  });

  const relevantEdges = graph.edges.filter((edge) => {
    if (normalized.includes("promises")) {
      return edge.type.includes("PROMISE") || edge.type.includes("FOLLOWUP");
    }

    if (normalized.includes("decisions") || normalized.includes("follow-up")) {
      return edge.type === "MEETING_CREATED_DECISION" || edge.type === "DECISION_CREATED_TASK";
    }

    if (normalized.includes("customer") && normalized.includes("shipped")) {
      return (
        edge.type === "CUSTOMER_REQUESTED_FEATURE" ||
        edge.type === "FEATURE_REQUEST_LINKED_TO_REVENUE" ||
        edge.type === "ISSUE_LINKED_TO_CODE_CHANGE"
      );
    }

    if (normalized.includes("bugs")) {
      return edge.type === "BUG_REPORTED_BY_CUSTOMER";
    }

    if (normalized.includes("revenue")) {
      return edge.type === "FEATURE_REQUEST_LINKED_TO_REVENUE";
    }

    return false;
  });

  if (relevantEdges.length === 0) {
    return undefined;
  }

  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const citations = relevantEdges.slice(0, 5).flatMap((edge) => {
    const artifact = artifactById.get(edge.sourceArtifactId);

    if (!artifact) {
      return [];
    }

    return {
      artifactId: artifact.id,
      title: artifact.title,
      sourceType: artifact.sourceType,
      url: artifact.url,
      quote: edge.evidenceQuote,
      confidence: edge.confidence >= 0.8 ? ("high" as const) : ("medium" as const),
    };
  });
  const answerLines = relevantEdges.slice(0, 5).map((edge) => {
    const source = nodeById.get(edge.sourceNodeId);
    const target = nodeById.get(edge.targetNodeId);
    return `- ${source?.name ?? "Unknown"} -> ${target?.name ?? "Unknown"} (${edge.type})`;
  });

  const result: MemoryQueryResult = {
    question,
    answer: `Based on the operational graph:\n${answerLines.join("\n")}`,
    citations,
    provider: "graph",
    model: "deterministic-graph-query-v1",
    confidence: citations.some((citation) => citation.confidence === "high") ? "high" : "medium",
    evidenceLabel: "Graph answer traced to extracted nodes, edges, and source evidence",
    retrievedEvidence: [],
    createdAt: new Date().toISOString(),
  };

  await recordAuditEvent(user, {
    action: "GRAPH_QUERY_ANSWERED",
    subjectType: "Graph",
    metadata: {
      question,
      citationCount: citations.length,
      edgeCount: relevantEdges.length,
    },
  });

  return result;
}
