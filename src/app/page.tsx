import Link from "next/link";
import { CommandCenter } from "@/components/command-center";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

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
      <div className="hero-panel">
        <span className="eyebrow">Operating intelligence</span>
        <h1>SignalNerve is the operating intelligence layer for AI-native teams.</h1>
        <p>
          It turns GitHub, Slack, Linear, meetings, and tickets into company memory, an operational
          graph, risk alerts, and human-approved actions.
        </p>
        <div className="button-row">
          <Link className="primary-button" href="/login">
            Request design partner access
          </Link>
          <Link className="secondary-button" href="/demo">
            Watch demo
          </Link>
        </div>
      </div>

      <div className="landing-grid">
        <article className="panel">
          <span className="source-type">Product loop</span>
          <h2>Capture, reason, act</h2>
          <p>SignalNerve connects source evidence to alerts, decisions, and approval-ready work.</p>
        </article>
        <article className="panel preview-panel">
          <span className="source-type">Product preview</span>
          <h2>3 risks need attention</h2>
          <div className="mini-list">
            <span>Roadmap promise has no owner</span>
            <span>Repeated issue has no bug</span>
            <span>2 actions waiting for approval</span>
          </div>
        </article>
        <article className="panel">
          <span className="source-type">Trust promise</span>
          <h2>Evidence first</h2>
          <p>Every answer cites source artifacts. Meaningful actions require human approval.</p>
        </article>
        <article className="panel">
          <span className="source-type">CTA</span>
          <h2>Start with one repo</h2>
          <p>Connect read-only GitHub data, ask useful questions, and inspect the evidence.</p>
        </article>
      </div>
    </section>
  );
}
