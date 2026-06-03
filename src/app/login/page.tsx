import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Design partner login</span>
        <h1>Sign in to SignalNerve</h1>
        <p>Access your workspace, sources, evidence, and approvals.</p>
      </section>
      <LoginForm />
    </>
  );
}
