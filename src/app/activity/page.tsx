import { getPlaceholderSession } from "@/server/auth/session";
import { listActivity } from "@/server/operating/service";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const events = await listActivity(getPlaceholderSession());

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Activity</span>
        <h1>System activity and audit trail</h1>
        <p>
          Review ingestion, query, graph extraction, report, alert, workflow, action, approval, and
          execution events.
        </p>
      </section>
      <section className="stack">
        <article className="panel">
          <h2>Recent audit events</h2>
          <div className="graph-list">
            {events.map((event) => (
              <div className="citation" key={event.id}>
                <strong>{event.action}</strong>
                <span>
                  {event.subjectType} {event.subjectId ? `#${event.subjectId}` : ""} ·{" "}
                  {new Date(event.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}
