import { ReportsControlPanel } from "@/components/reports-control-panel";

export default function ReportsPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Reports</span>
        <h1>Weekly operating reports</h1>
        <p>
          Generate evidence-backed operating reports from company memory, graph relationships,
          intelligence alerts, and explainable risk scores.
        </p>
      </section>
      <ReportsControlPanel />
    </>
  );
}
