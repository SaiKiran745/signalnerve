"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmptyState, FeedbackBanner, LoadingState } from "@/components/premium-ui";
import type { GraphChainStep, GraphSnapshot, GraphStats } from "@/types/company-brain";

type GraphResponse = {
  stats: GraphStats;
  graph: GraphSnapshot;
  chain: GraphChainStep[];
};

export function GraphExplorer() {
  const [data, setData] = useState<GraphResponse | null>(null);
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isExtracting, setIsExtracting] = useState(false);
  const [banner, setBanner] = useState<{
    title: string;
    body?: string;
    tone?: "info" | "success" | "warning" | "error";
  } | null>(null);

  async function loadGraph() {
    setIsLoading(true);
    try {
      const response = await fetch("/api/graph", { cache: "no-store" });
      const nextData = (await response.json()) as GraphResponse & { error?: string };
      if (response.status === 401) {
        setBanner({
          tone: "warning",
          title: "Please log in",
          body: "Sign in to inspect the graph.",
        });
        return;
      }
      if (!response.ok) {
        setBanner({ tone: "error", title: "Graph unavailable", body: nextData.error });
        return;
      }
      setData(nextData);
    } catch {
      setBanner({ tone: "error", title: "Graph unavailable", body: "Try again in a moment." });
    } finally {
      setIsLoading(false);
    }
  }

  async function extractGraph() {
    setIsExtracting(true);
    setBanner({
      tone: "info",
      title: "Extracting graph",
      body: "Finding relationships with source evidence.",
    });
    try {
      const seedResponse = await fetch("/api/demo/seed", { method: "POST" });
      if (seedResponse.status === 401) {
        setBanner({
          tone: "warning",
          title: "Please log in",
          body: "Sign in to extract the graph.",
        });
        return;
      }
      const response = await fetch("/api/graph", { method: "POST" });
      const nextData = (await response.json()) as GraphResponse & { error?: string };
      if (response.status === 401) {
        setBanner({
          tone: "warning",
          title: "Please log in",
          body: "Sign in to extract the graph.",
        });
        return;
      }
      if (!response.ok) {
        setBanner({ tone: "error", title: "Graph extraction failed", body: nextData.error });
        return;
      }
      setData(nextData);
      setBanner({
        tone: "success",
        title: "Graph extracted",
        body: "Relationships are ready to inspect.",
      });
    } catch {
      setBanner({
        tone: "error",
        title: "Graph extraction failed",
        body: "Try again in a moment.",
      });
    } finally {
      setIsExtracting(false);
    }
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
          Extract graph
        </button>
        <span className="muted">
          {isExtracting ? "Extracting..." : "Relationships are shown only with source evidence."}
        </span>
      </div>
      {banner ? (
        <FeedbackBanner title={banner.title} body={banner.body} tone={banner.tone} />
      ) : null}
      {isLoading ? <LoadingState label="Loading graph" /> : null}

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
        <h2>Evidence chain</h2>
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
        {data && data.chain.length === 0 ? (
          <EmptyState
            title="No chain yet"
            body="Sync a source and extract the graph to see relationships."
          />
        ) : null}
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
