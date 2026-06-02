"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SourceArtifact } from "@/types/company-brain";

type MemoryArtifact = SourceArtifact & {
  chunkCount: number;
};

export function MemoryBrowser() {
  const [artifacts, setArtifacts] = useState<MemoryArtifact[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  async function loadMemory() {
    setIsLoading(true);
    const response = await fetch("/api/memory", { cache: "no-store" });
    const data = (await response.json()) as { artifacts: MemoryArtifact[] };
    setArtifacts(data.artifacts);
    setIsLoading(false);
  }

  async function seedDemoData() {
    setIsLoading(true);
    await fetch("/api/demo/seed", { method: "POST" });
    await loadMemory();
  }

  useEffect(() => {
    void loadMemory();
  }, []);

  if (isLoading) {
    return <p className="muted">Loading memory...</p>;
  }

  return (
    <section className="stack">
      <div className="action-bar">
        <button className="primary-button" onClick={() => void seedDemoData()}>
          Seed demo company data
        </button>
        <span className="muted">{artifacts.length} artifacts in memory</span>
      </div>

      {artifacts.length === 0 ? (
        <div className="empty-state">
          <strong>No company memory ingested yet.</strong>
          <p>Seed demo data or sync sources to populate searchable company memory.</p>
        </div>
      ) : (
        <div className="artifact-list">
          {artifacts.map((artifact) => (
            <Link className="artifact-row" href={`/memory/${artifact.id}`} key={artifact.id}>
              <div>
                <span className="source-type">{artifact.sourceType}</span>
                <h2>{artifact.title}</h2>
                <p>{artifact.body}</p>
              </div>
              <div className="artifact-meta">
                <span>{artifact.chunkCount} chunks</span>
                <span>{artifact.confidence} confidence</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
