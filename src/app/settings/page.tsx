import { PageContent, PageHeader } from "@/components/premium-ui";
import { getPlaceholderSession } from "@/server/auth/session";
import { getSettingsSummary } from "@/server/operating/service";
import { getFeatureFlags } from "@/server/runtime/feature-flags";
import { integrationSecretKeyConfigured } from "@/server/security/integration-secrets";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const flags = getFeatureFlags();
  const settings = getSettingsSummary(getPlaceholderSession());
  const organizationName = settings.organization.name.replace(
    "Local Demo Organization",
    "SignalNerve Workspace",
  );

  return (
    <PageContent>
      <PageHeader
        eyebrow="Settings"
        title="Manage workspace, sources, security, and developer settings."
        description="Keep operating controls in one place."
      />

      <section className="settings-tabs">
        <article className="panel">
          <span className="source-type">Workspace</span>
          <h2>Organization</h2>
          <dl className="metadata-list">
            <div>
              <dt>Name</dt>
              <dd>{organizationName}</dd>
            </div>
            <div>
              <dt>Current user</dt>
              <dd>{settings.currentUser.email}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{settings.currentUser.role}</dd>
            </div>
          </dl>
        </article>

        <article className="panel">
          <span className="source-type">Sources</span>
          <h2>Connected data</h2>
          <p>
            Connect read-only GitHub and Slack sources. Demo data in Ask is{" "}
            {flags.hideDemoDataFromAsk ? "hidden" : "available"}.
          </p>
        </article>

        <article className="panel">
          <span className="source-type">Security</span>
          <h2>Approval policy</h2>
          <p>
            Recommendations can be previewed and edited. Meaningful actions require human approval.
          </p>
        </article>

        {flags.developerStatus ? (
          <article className="panel developer-panel">
            <span className="source-type">Developer</span>
            <h2>Runtime details</h2>
            <h3>Production readiness checklist</h3>
            <dl className="metadata-list readiness-list">
              <div>
                <dt>Integration secret encryption</dt>
                <dd>{integrationSecretKeyConfigured() ? "ready" : "needs attention"}</dd>
              </div>
              {Object.entries(settings.productionReadiness).map(([key, value]) => (
                <div key={key}>
                  <dt>{readinessLabel(key)}</dt>
                  <dd>{value ? "ready" : "needs attention"}</dd>
                </div>
              ))}
            </dl>
            <pre className="code-block">{JSON.stringify(settings, null, 2)}</pre>
          </article>
        ) : null}
      </section>
    </PageContent>
  );
}

function readinessLabel(value: string) {
  return value.replace(/([A-Z])/g, " $1").replace(/^./, (character) => character.toUpperCase());
}
