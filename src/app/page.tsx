import { CommandCenter } from "@/components/command-center";
import {
  CTAButton,
  PageContent,
  PageHeader,
  PageSection,
  PublicNav,
  SecondaryButton,
} from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";

const productLoop = [
  "Connect Sources",
  "Build memory",
  "Detect Problems",
  "Recommend Actions",
  "Track Outcomes",
];

const previews = [
  {
    title: "Command Center",
    body: "See the health of the company in one focused operating surface.",
  },
  {
    title: "Ask",
    body: "Ask what changed, what is blocked, and where evidence points next.",
  },
  {
    title: "Intelligence",
    body: "Turn scattered activity into risks, alerts, and weekly briefs.",
  },
  {
    title: "Actions",
    body: "Preview, approve, and track recommended follow-up work.",
  },
];

const pillars = ["Company Memory", "Operational Intelligence", "Execution Layer"];

const trust = ["Security", "Auditability", "Human Approval"];

export default function HomePage() {
  const flags = getFeatureFlags();

  if (!flags.publicLanding) {
    return (
      <PageContent>
        <PageHeader
          eyebrow="Command Center"
          title="What needs attention right now?"
          description="Risks, approvals, sources, and operating signals in one focused view."
        />
        <CommandCenter demoEnabled={flags.demoMode} />
      </PageContent>
    );
  }

  return (
    <section className="landing-page">
      <PublicNav />

      <section className="hero-panel">
        <div className="hero-copy">
          <span className="eyebrow">SignalNerve</span>
          <h1>The Operating System For Your Company</h1>
          <p>Turn company activity into memory, intelligence, and approved action.</p>
          <div className="button-row">
            <CTAButton href="/login">Get Started</CTAButton>
            <SecondaryButton href="/demo">Book Demo</SecondaryButton>
          </div>
        </div>
        <div className="hero-preview" aria-label="SignalNerve product preview">
          <div className="preview-topline">
            <span>Company health</span>
            <strong>86</strong>
          </div>
          <div className="preview-stack">
            <span>3 risks need attention</span>
            <span>2 actions waiting for approval</span>
            <span>GitHub synced recently</span>
          </div>
        </div>
      </section>

      <PageSection eyebrow="Product loop" title="From scattered work to tracked outcomes">
        <div className="loop-strip">
          {productLoop.map((step, index) => (
            <div className="loop-step" key={step}>
              <span>{index + 1}</span>
              <strong>{step}</strong>
            </div>
          ))}
        </div>
      </PageSection>

      <PageSection eyebrow="Product previews" title="One system for operating work">
        <div className="landing-grid">
          {previews.map((capability) => (
            <article className="panel" key={capability.title}>
              <h2>{capability.title}</h2>
              <p>{capability.body}</p>
            </article>
          ))}
        </div>
      </PageSection>

      <PageSection eyebrow="Why SignalNerve" title="Built for the operating loop">
        <div className="landing-grid three-up">
          {pillars.map((pillar) => (
            <article className="panel pillar-card" key={pillar}>
              <span className="source-type">{pillar}</span>
              <h2>{pillar}</h2>
              <p>Connect evidence, understand what matters, and move safely.</p>
            </article>
          ))}
        </div>
      </PageSection>

      <PageSection eyebrow="Trust" title="Designed for serious teams">
        <div className="landing-grid three-up">
          {trust.map((item) => (
            <article className="panel" key={item}>
              <h2>{item}</h2>
              <p>Read-only first, cited by default, and gated before execution.</p>
            </article>
          ))}
        </div>
      </PageSection>

      <section className="landing-section landing-trust" id="pricing">
        <article className="panel final-cta">
          <span className="eyebrow">Start Building Your Company Brain</span>
          <h2>Connect one source. Ask one question. See the operating loop.</h2>
          <div className="button-row">
            <CTAButton href="/login">Get Started</CTAButton>
            <SecondaryButton href="/trust">Read trust notes</SecondaryButton>
          </div>
        </article>
      </section>
    </section>
  );
}
