import { AlertsControlPanel } from "@/components/alerts-control-panel";

export default function AlertsPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Alerts</span>
        <h1>Closed-loop intelligence alerts</h1>
        <p>
          Evidence-backed operational gaps detected from company memory and graph relationships.
          Alerts can be acknowledged, resolved, dismissed, and improved with feedback.
        </p>
      </section>
      <AlertsControlPanel />
    </>
  );
}
