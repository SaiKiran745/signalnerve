import { SourcesControlPanel } from "@/components/sources-control-panel";

export default function SourcesPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Sources</span>
        <h1>Sync demo company activity</h1>
        <p>
          Phase 1 uses explicit demo adapters behind the same interface real OAuth integrations will
          use later. Syncing a source ingests artifacts, chunks text, creates embeddings, and
          records audit events.
        </p>
      </section>
      <SourcesControlPanel />
    </>
  );
}
