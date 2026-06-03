import { AskCompanyMemory } from "@/components/ask-company-memory";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function AskPage() {
  const flags = getFeatureFlags();

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Ask</span>
        <h1>Ask SignalNerve what changed, what is blocked, and what needs attention</h1>
        <p>Answers stay grounded in citations, graph evidence, and approval-ready next steps.</p>
      </section>
      <AskCompanyMemory demoEnabled={flags.demoMode} />
    </>
  );
}
