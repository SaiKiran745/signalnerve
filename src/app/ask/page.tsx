import { AskCompanyMemory } from "@/components/ask-company-memory";
import { PageContent, PageHeader } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

export default function AskPage() {
  const flags = getFeatureFlags();

  return (
    <PageContent>
      <PageHeader
        eyebrow="Ask"
        title="Ask SignalNerve anything about your company."
        description="Get cited answers, related risks, graph context, and recommended next steps."
      />
      <AskCompanyMemory demoEnabled={flags.demoMode} hideDemoData={flags.hideDemoDataFromAsk} />
    </PageContent>
  );
}
