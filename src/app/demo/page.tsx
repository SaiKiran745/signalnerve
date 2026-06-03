import { GuidedDemo } from "@/components/guided-demo";

export default function DemoPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">YC demo</span>
        <h1>Run the SignalNerve loop</h1>
        <p>From source activity to evidence-backed risk, action, approval, and audit trail.</p>
      </section>
      <GuidedDemo />
    </>
  );
}
