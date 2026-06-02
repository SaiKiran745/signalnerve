"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { GraphChainStep, GraphSnapshot, GraphStats } from "@/types/company-brain";

type GraphResponse = {
  stats: GraphStats;
  graph: GraphSnapshot;
  chain: GraphChainStep[];
};

export function GraphExplorer() {
  const [data, setData] = useState<GraphResponse | null>(null);
  const [query, setQuery] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);

  async function loadGraph() {
    const response = await fetch("/api/graph", { cache: "no-store" });
    setData((await response.json()) as GraphResponse);
  }

  async function extractGraph() {
    setIsExtracting(true);
    await fetch("/api/demo/seed", { method: "POST" });
    const response = await fetch("/api/graph", { method: "POST" });
    setData((await response.json()) as GraphResponse);
    setIsExtracting(false);
  }

  useEffect(() => {
    void loadGraph();
  }, []);

  const nodes = useMemo(() => {
    const allNodes = data?.graph.nodes ?? [];
    const normalized = query.toLowerCase();

    return normalized
      ? allNodes.filter(
          (node) =>
            node.name.toLowerCase().includes(normalized) ||
            node.type.toLowerCase().includes(normalized),
        )
      : allNodes;
  }, [data, query]);

  return (
    <section className="stack">
      <div className="action-bar">
        <button
          className="primary-button"
          onClick={() => void extractGraph()}
          disabled={isExtracting}
        >
          Extract demo graph
        </button>
        <span className="muted">
          {isExtracting
            ? "Extracting..."
            : "Graph extraction is deterministic and evidence-backed."}
        </span>
      </div>

      <div className="dashboard-grid">
        <article className="panel">
          <span className="metric">{data?.stats.nodeCount ?? 0}</span>
          <h2>Nodes</h2>
          <p>People, customers, decisions, tasks, issues, meetings, and code changes.</p>
        </article>
        <article className="panel">
          <span className="metric">{data?.stats.edgeCount ?? 0}</span>
          <h2>Edges</h2>
          <p>Relationships extracted only when source evidence exists.</p>
        </article>
        <article className="panel">
          <span className="metric">{data?.stats.lowConfidenceEdges.length ?? 0}</span>
          <h2>Needs review</h2>
          <p>Lower-confidence relationships stay marked for human inspection.</p>
        </article>
      </div>

      <article className="panel">
        <h2>Required demo chain</h2>
        <div className="chain-row">
          {(data?.chain ?? []).map((step, index) => (
            <div className="chain-step" key={step.node.id}>
              <Link href={`/graph/${step.node.id}`}>
                <span>{step.node.type}</span>
                <strong>{step.node.name}</strong>
              </Link>
              {index < (data?.chain.length ?? 0) - 1 ? <em>→</em> : null}
            </div>
          ))}
        </div>
      </article>

      <article className="panel">
        <div className="row-between">
          <h2>Entity list</h2>
          <input
            className="search-input"
            placeholder="Search graph entities"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="graph-list">
          {nodes.map((node) => (
            <Link className="graph-row" href={`/graph/${node.id}`} key={node.id}>
              <div>
                <span className="source-type">{node.type}</span>
                <strong>{node.name}</strong>
                <p>{node.evidenceQuote}</p>
              </div>
              <span className="status-pill">{Math.round(node.confidence * 100)}%</span>
            </Link>
          ))}
        </div>
      </article>
    </section>
  );
}
