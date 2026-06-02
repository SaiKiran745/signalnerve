import Link from "next/link";
import { notFound } from "next/navigation";
import type { RoleView } from "@/types/company-brain";
import { getPlaceholderSession } from "@/server/auth/session";
import { getRoleOperatingView } from "@/server/operating/service";

const roles = new Set([
  "founder",
  "product",
  "engineering",
  "customer-success",
  "support",
  "sales",
]);

type Props = {
  params: Promise<{ role: string }>;
};

export default async function RolePage({ params }: Props) {
  const { role } = await params;

  if (!roles.has(role)) {
    notFound();
  }

  const view = await getRoleOperatingView(getPlaceholderSession(), role as RoleView);

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Role View</span>
        <h1>{view.title}</h1>
        <p>{view.priorities.join(" · ")}</p>
      </section>
      <section className="detail-grid">
        <Panel title="Alerts">
          {view.alerts.map((alert) => (
            <Link className="citation" href={`/alerts/${alert.id}`} key={alert.id}>
              <strong>{alert.title}</strong>
              <span>{alert.explanation}</span>
            </Link>
          ))}
        </Panel>
        <Panel title="Risks">
          {view.risks.map((risk) => (
            <div className="citation" key={risk.id}>
              <strong>{risk.subjectName}</strong>
              <span>{risk.reason}</span>
            </div>
          ))}
        </Panel>
        <Panel title="Actions">
          {view.actions.map((action) => (
            <Link className="citation" href={`/actions/${action.id}`} key={action.id}>
              <strong>{action.title}</strong>
              <span>{action.status}</span>
            </Link>
          ))}
        </Panel>
        <Panel title="Graph context">
          {view.graphNodes.map((node) => (
            <Link className="citation" href={`/graph/${node.id}`} key={node.id}>
              <strong>{node.name}</strong>
              <span>{node.evidenceQuote}</span>
            </Link>
          ))}
        </Panel>
      </section>
    </>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="panel">
      <h2>{title}</h2>
      <div className="graph-list">{children}</div>
    </article>
  );
}
