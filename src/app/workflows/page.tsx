import { WorkflowsPanel } from "@/components/workflows-panel";
import { PageContent, PageHeader } from "@/components/premium-ui";

export default function WorkflowsPage() {
  return (
    <PageContent>
      <PageHeader
        eyebrow="Workflows"
        title="Run operating workflows."
        description="Generate leadership, planning, customer-risk, support, and roadmap briefs."
      />
      <WorkflowsPanel />
    </PageContent>
  );
}
