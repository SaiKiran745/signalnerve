import { ActionsControlPanel } from "@/components/actions-control-panel";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function ActionsPage() {
  const flags = getFeatureFlags();

  return (
    <PageContent>
      <PageHeader
        eyebrow="Actions"
        title="Approve or reject recommended actions."
        description="Review evidence, edit previews, and execute only after human approval."
      />
      <ActionsControlPanel mockActionsEnabled={flags.mockActions} demoEnabled={flags.demoMode} />
    </PageContent>
  );
}
