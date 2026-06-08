import { AskCompanyMemory } from "@/components/ask-company-memory";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function AskPage() {
  const flags = getFeatureFlags();

  return (
    <PageContent>
      <PageHeader
        eyebrow="Ask"
        title="Ask SignalNerve"
        description="Ask about your company, repo, risks, work, and decisions."
      />
      <AskCompanyMemory demoEnabled={flags.demoMode} hideDemoData={flags.hideDemoDataFromAsk} />
    </PageContent>
  );
}
