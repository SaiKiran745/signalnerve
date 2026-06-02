import { AgentWorkspace } from "@/components/agent-workspace";

export default function AgentPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Agent Workspace</span>
        <h1>Evidence-backed operating tasks</h1>
        <p>
          Ask the company brain to prepare briefs, investigate risks, summarize blockers, and
          propose actions. Execution stays approval-gated.
        </p>
      </section>
      <AgentWorkspace />
    </>
  );
}
