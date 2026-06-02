const sections = [
  {
    title: "Problem",
    body: "AI-native teams create decisions, promises, risks, customer signals, and delivery work across many tools. Leaders cannot see the operating truth without asking people to reconstruct it manually.",
  },
  {
    title: "Solution",
    body: "Company Brain ingests source activity, creates cited company memory, extracts an operational graph, detects gaps, proposes actions, and keeps every step traceable.",
  },
  {
    title: "Why now",
    body: "Companies are already using AI in every workflow, but their operating memory is still fragmented. LLMs make synthesis possible; permissions and citations make it usable.",
  },
  {
    title: "Target users",
    body: "Founders, product leaders, engineering leads, customer success, support, and sales teams at fast-moving AI-native companies.",
  },
  {
    title: "Product loop",
    body: "Capture work -> structure memory -> build graph -> detect gaps -> generate reports -> propose safe actions -> human approves -> audit everything.",
  },
  {
    title: "Why existing tools are insufficient",
    body: "Search tools find artifacts. BI tools need structured inputs. Project tools track assigned work. Company Brain connects source evidence to operating decisions and action workflows.",
  },
  {
    title: "Current technical status",
    body: "Postgres-backed memory, graph, alerts, risk scores, reports, permissioned actions, workflows, role views, agent workspace, audit center, and guided demo are implemented.",
  },
  {
    title: "Next milestones",
    body: "Real GitHub sync rollout, production auth provider wiring, Slack/Linear OAuth, pgvector ranking in production, onboarding for early design partners, and SOC2-oriented controls.",
  },
];

export default function PitchPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Internal pitch</span>
        <h1>Company Brain is an AI operating system for company memory and execution</h1>
        <p>
          Built for YC-style clarity: what hurts, why this product exists, how the loop works, and
          what is real today.
        </p>
      </section>

      <section className="dashboard-grid">
        <article className="panel">
          <span className="metric">1</span>
          <h2>Operating loop</h2>
          <p>Evidence-backed detection, recommendation, approval, action, and audit.</p>
        </article>
        <article className="panel">
          <span className="metric">5</span>
          <h2>Core layers</h2>
          <p>Memory, graph, intelligence, actions, and command center.</p>
        </article>
        <article className="panel">
          <span className="metric">0</span>
          <h2>Silent actions</h2>
          <p>Every meaningful action is previewed, approved, and audited.</p>
        </article>
      </section>

      <section className="detail-grid">
        {sections.map((section) => (
          <article className="panel" key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </article>
        ))}
      </section>
    </>
  );
}
