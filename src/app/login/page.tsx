import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Design partner login</span>
        <h1>Sign in to Company Brain</h1>
        <p>
          Use the environment-backed auth provider for one real workspace. Demo mode remains
          available when auth is not required.
        </p>
      </section>
      <LoginForm />
    </>
  );
}
