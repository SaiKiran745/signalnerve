import { CommandCenter } from "@/components/command-center";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function CommandCenterPage() {
  const flags = getFeatureFlags();

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Command Center</span>
        <h1>What needs attention right now?</h1>
        <p>Risks, approvals, sources, and operating signals in one focused view.</p>
      </section>
      <CommandCenter demoEnabled={flags.demoMode} />
    </>
  );
}
