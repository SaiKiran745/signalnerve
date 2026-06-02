import { WorkflowsPanel } from "@/components/workflows-panel";

export default function WorkflowsPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Workflows</span>
        <h1>Operating workflows</h1>
        <p>
          Generate evidence-backed briefs for recurring company cadences. Workflows can propose
          actions, but execution remains approval-gated.
        </p>
      </section>
      <WorkflowsPanel />
    </>
  );
}
