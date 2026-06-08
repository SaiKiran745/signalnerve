import { CommandCenter } from "@/components/command-center";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function CommandCenterPage() {
  const flags = getFeatureFlags();

  return (
    <PageContent>
      <PageHeader
        eyebrow="Command Center"
        title="What needs attention right now?"
        description="Risks, approvals, source status, and recent activity in one operating view."
      />
      <CommandCenter demoEnabled={flags.demoMode} hideDemoDataFromAsk={flags.hideDemoDataFromAsk} />
    </PageContent>
  );
}
