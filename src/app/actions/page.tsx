import { ActionsControlPanel } from "@/components/actions-control-panel";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function ActionsPage() {
  const flags = getFeatureFlags();

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Actions</span>
        <h1>Review what SignalNerve recommends next</h1>
        <p>Preview, edit, approve, reject, and execute only after human review.</p>
      </section>
      <ActionsControlPanel mockActionsEnabled={flags.mockActions} />
    </>
  );
}
