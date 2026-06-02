import { AskCompanyMemory } from "@/components/ask-company-memory";

export default function AskPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Ask</span>
        <h1>Ask across company memory</h1>
        <p>
          Query the ingested memory layer. Answers are generated only from retrieved source chunks
          and include citations plus an evidence label.
        </p>
      </section>
      <AskCompanyMemory />
    </>
  );
}
