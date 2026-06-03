import { GraphExplorer } from "@/components/graph-explorer";
import { PageHeader } from "@/components/premium-ui";

export default function GraphPage() {
  return (
    <>
      <PageHeader
        eyebrow="Graph"
        title="Explore relationships between people, work, decisions, and code."
        description="Trace how source evidence connects customers, projects, issues, and changes."
      />
      <GraphExplorer />
    </>
  );
}
