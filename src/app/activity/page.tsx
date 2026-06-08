import { PageContent, PageHeader } from "@/components/premium-ui";
import { getPlaceholderSession } from "@/server/auth/session";
import { listActivity } from "@/server/operating/service";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const events = await listActivity(getPlaceholderSession());

  return (
    <PageContent>
      <PageHeader
        eyebrow="Activity"
        title="Review audit trail and system activity."
        description="See ingestion, queries, graph extraction, reports, alerts, workflows, approvals, and execution events."
      />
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
    </PageContent>
  );
}
