import Link from "next/link";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <section className="login-page">
      <nav className="landing-nav" aria-label="Login navigation">
        <Link className="landing-brand" href="/">
          <strong>SignalNerve</strong>
          <span>Operating intelligence</span>
        </Link>
        <Link className="secondary-button compact-button" href="/">
          Back to overview
        </Link>
      </nav>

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
