import { LoginForm } from "@/components/login-form";
import { PublicNav } from "@/components/premium-ui";
import { getAuthPasswordReadiness } from "@/server/auth/session";

export default function LoginPage() {
  const authReadiness = getAuthPasswordReadiness();

  return (
    <section className="login-page">
      <PublicNav showLogin={false} ctaLabel="Back to overview" ctaHref="/" />

      <div className="login-layout">
        <div className="login-copy">
          <span className="eyebrow">Design partner access</span>
          <h1>Run your operating loop from one trusted surface.</h1>
          <p>Read-only first. Evidence-backed. Human-approved actions.</p>
          <div className="login-visual">
            <div className="preview-topline">
              <span>Today</span>
              <strong>4 signals</strong>
            </div>
            <div className="preview-stack">
              <span>Customer promise needs an owner</span>
              <span>Engineering work is waiting on review</span>
              <span>Weekly brief is ready</span>
            </div>
          </div>
        </div>
        <LoginForm showDevDefaults={!authReadiness.isProduction} />
      </div>
    </section>
  );
}
