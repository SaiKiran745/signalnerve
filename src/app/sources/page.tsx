import { SourcesControlPanel } from "@/components/sources-control-panel";
import { PageHeader } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function SourcesPage() {
  const flags = getFeatureFlags();

  return (
    <>
      <PageHeader
        eyebrow="Sources"
        title="Connect your first source."
        description="Start with GitHub, sync one repo, and ask your first cited question."
      />
      <SourcesControlPanel demoEnabled={flags.demoMode} />
    </>
  );
}
