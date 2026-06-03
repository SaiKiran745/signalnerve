import { MemoryBrowser } from "@/components/memory-browser";
import { PageHeader } from "@/components/premium-ui";

export default function MemoryPage() {
  return (
    <>
      <PageHeader
        eyebrow="Memory"
        title="Browse captured company knowledge."
        description="Inspect source artifacts, metadata, chunks, and citation evidence."
      />
      <MemoryBrowser />
    </>
  );
}
