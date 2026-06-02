import { GraphExplorer } from "@/components/graph-explorer";

export default function GraphPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Graph</span>
        <h1>Operational graph</h1>
        <p>
          Extract evidence-backed entities and relationships from company memory. The graph chain
          below must show Customer → Feature Request → Meeting/Artifact → Decision → Task/Issue →
          CodeChange for Phase 2 to count as done.
        </p>
      </section>
      <GraphExplorer />
    </>
  );
}
