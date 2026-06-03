import { SourcesControlPanel } from "@/components/sources-control-panel";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function SourcesPage() {
  const flags = getFeatureFlags();

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Sources</span>
        <h1>Connect the work SignalNerve should understand</h1>
        <p>Start with GitHub, then ask questions over cited company memory.</p>
      </section>
      <SourcesControlPanel demoEnabled={flags.demoMode} />
    </>
  );
}
