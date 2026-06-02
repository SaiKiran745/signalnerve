import { MemoryBrowser } from "@/components/memory-browser";

export default function MemoryPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Memory</span>
        <h1>Ingested source artifacts</h1>
        <p>
          Browse normalized company work artifacts across Slack, GitHub, Linear/Jira, Notion, and
          meeting transcripts. Each artifact keeps source metadata and chunk evidence for citations.
        </p>
      </section>
      <MemoryBrowser />
    </>
  );
}
