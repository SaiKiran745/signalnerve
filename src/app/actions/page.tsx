import { ActionsControlPanel } from "@/components/actions-control-panel";
import { PageHeader } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function ActionsPage() {
  const flags = getFeatureFlags();

  return (
    <>
      <PageHeader
        eyebrow="Actions"
        title="Approve or reject recommended actions."
        description="Review evidence, edit previews, and execute only after human approval."
      />
      <ActionsControlPanel mockActionsEnabled={flags.mockActions} />
    </>
  );
}
