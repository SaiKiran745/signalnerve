import { getPlaceholderSession } from "@/server/auth/session";
import { getSettingsSummary } from "@/server/operating/service";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const settings = getSettingsSummary(getPlaceholderSession());

  return (
    <>
      <section className="page-header">
        <span className="eyebrow">Settings</span>
        <h1>Admin and security foundation</h1>
        <p>
          Placeholder settings for organization, storage, user role, permissions, retention,
          approval policy, and integration mode.
        </p>
      </section>
      <section className="panel warning-panel">
        <span className="source-type">Trust and security posture</span>
        <h2>Controlled design-partner readiness</h2>
        <p>
          SignalNerve is ready for one scoped GitHub repository in a controlled workspace. GitHub
          tokens are still stored in plaintext, demo fallback auth may be active locally, and source
          data is encrypted only by database/provider defaults until encrypted secret storage and
          production retention controls are added.
        </p>
      </section>
      <section className="detail-grid">
        {Object.entries(settings).map(([key, value]) => (
          <article className="panel" key={key}>
            <h2>{key}</h2>
            <pre className="code-block">{JSON.stringify(value, null, 2)}</pre>
          </article>
        ))}
      </section>
    </>
  );
}
