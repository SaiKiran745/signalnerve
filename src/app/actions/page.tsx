import { ActionsControlPanel } from "@/components/actions-control-panel";

export default function ActionsPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Actions</span>
        <h1>Permissioned agent actions</h1>
        <p>
          Preview, edit, approve, reject, and execute demo-safe actions proposed from alerts, risks,
          graph evidence, and source artifacts. No meaningful action executes without approval.
        </p>
      </section>
      <ActionsControlPanel />
    </>
  );
}
