import { LoginForm } from "@/components/login-form";
import { PublicNav } from "@/components/premium-ui";

export default function LoginPage() {
  return (
    <section className="login-page">
      <PublicNav showLogin={false} ctaLabel="Back to overview" ctaHref="/" />

      <div className="login-layout">
        <div className="login-copy">
          <span className="eyebrow">Design partner access</span>
          <h1>Run the company from one evidence-backed command surface.</h1>
          <p>Read-only first. Evidence-backed. Human-approved actions.</p>
          <div className="mini-list">
            <span>Company memory</span>
            <span>Operational graph</span>
            <span>Risk alerts</span>
            <span>Approval queue</span>
          </div>
        </div>
        <LoginForm />
      </div>
    </section>
  );
}
