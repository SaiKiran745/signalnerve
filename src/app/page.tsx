import Link from "next/link";
import { CommandCenter } from "@/components/command-center";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

const productLoop = [
  "Capture activity",
  "Build memory",
  "Extract graph",
  "Detect risks",
  "Propose actions",
  "Keep audit trail",
];

const capabilities = [
  {
    title: "Ask with citations",
    body: "Get answers grounded in the work artifacts SignalNerve has seen.",
  },
  {
    title: "See operating risk",
    body: "Spot unresolved promises, repeated issues, blockers, and stale work.",
  },
  {
    title: "Approve safe actions",
    body: "Preview recommendations before anything moves beyond the system.",
  },
];

export default function HomePage() {
  const flags = getFeatureFlags();

  if (!flags.publicLanding) {
    return (
      <>
        <section className="page-header">
          <span className="eyebrow">Command Center</span>
          <h1>What needs attention right now?</h1>
          <p>Risks, approvals, sources, and operating signals in one focused view.</p>
        </section>
        <CommandCenter demoEnabled={flags.demoMode} />
      </>
    );
  }

  return (
    <section className="landing-page">
      <nav className="landing-nav" aria-label="Public navigation">
        <Link className="landing-brand" href="/">
          <strong>SignalNerve</strong>
          <span>Operating intelligence</span>
        </Link>
        <div className="button-row">
          <Link className="secondary-button compact-button" href="/login">
            Log in
          </Link>
          <Link className="primary-button compact-button" href="/login">
            Request access
          </Link>
        </div>
      </nav>

      <div className="hero-panel">
        <span className="eyebrow">Operating intelligence for AI-native teams</span>
        <h1>SignalNerve is the operating intelligence layer for AI-native teams.</h1>
        <p>
          It turns GitHub, Slack, Linear, meetings, and tickets into company memory, an operational
          graph, risk alerts, and human-approved actions.
        </p>
        <div className="button-row">
          <Link className="primary-button" href="/login">
            Request access
          </Link>
          <Link className="secondary-button" href="/demo">
            Watch demo
          </Link>
        </div>
      </div>

      <section className="landing-section">
        <div className="section-header">
          <span className="eyebrow">Product loop</span>
          <h2>From scattered work to approved action</h2>
        </div>
        <div className="loop-strip">
          {productLoop.map((step, index) => (
            <div className="loop-step" key={step}>
              <span>{index + 1}</span>
              <strong>{step}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <div className="section-header">
          <span className="eyebrow">What it can do</span>
          <h2>Run the operating loop with evidence</h2>
        </div>
        <div className="landing-grid three-up">
          {capabilities.map((capability) => (
            <article className="panel" key={capability.title}>
              <h2>{capability.title}</h2>
              <p>{capability.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section product-preview">
        <div className="preview-copy">
          <span className="eyebrow">Product preview</span>
          <h2>What needs attention right now?</h2>
          <p>See risks, approvals, source status, and recent activity in one command surface.</p>
        </div>
        <div className="preview-card-grid">
          <article className="panel preview-panel">
            <span className="metric">3</span>
            <h2>Risks need attention</h2>
            <p>Roadmap promise has no owner.</p>
          </article>
          <article className="panel">
            <span className="metric">2</span>
            <h2>Waiting for approval</h2>
            <p>Recommended actions are ready to review.</p>
          </article>
          <article className="panel">
            <span className="status-pill">Strong evidence</span>
            <h2>Cited answer</h2>
            <p>Every claim links back to source artifacts.</p>
          </article>
        </div>
      </section>

      <section className="landing-section landing-trust">
        <article className="panel">
          <span className="source-type">Trust promise</span>
          <h2>Read-only first. Evidence-backed. Human-approved actions.</h2>
          <p>
            SignalNerve is built so teams can inspect what it saw, why it matters, and what changed.
          </p>
        </article>
        <article className="panel final-cta">
          <h2>Start with one repo.</h2>
          <div className="button-row">
            <Link className="primary-button" href="/login">
              Open app
            </Link>
            <Link className="secondary-button" href="/trust">
              Read trust notes
            </Link>
          </div>
        </article>
      </section>
    </section>
  );
}
