import { GraphExplorer } from "@/components/graph-explorer";

export default function GraphPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Graph</span>
        <h1>Operational graph</h1>
        <p>
          Inspect the evidence-backed relationships between customers, requests, decisions, work,
          and code changes.
        </p>
      </section>
      <GraphExplorer />
    </>
  );
}
