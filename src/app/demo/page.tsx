import { GuidedDemo } from "@/components/guided-demo";

export default function DemoPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">YC demo</span>
        <h1>Run the Company Brain loop</h1>
        <p>
          A guided path from raw company activity to memory, graph, risks, report, proposed action,
          approval, execution, and audit trail.
        </p>
      </section>
      <GuidedDemo />
    </>
  );
}
