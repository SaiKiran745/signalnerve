import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("health endpoint", () => {
  it("reports phase, auth mode, storage, and integration status", async () => {
    const response = await GET();
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.service).toBe("signalnerve");
    expect(body.phase).toBe("9A");
    expect(body.authMode).toBeDefined();
    expect(body.authReady).toBeDefined();
    expect(body.ai.provider).toBeDefined();
    expect(body.ai.ready).toBeDefined();
    expect(body.storage).toBeDefined();
    expect(body.integrationMode.github).toBeDefined();
    expect(body.integrationMode.slack).toBeDefined();
    expect(body.realDataIngestion.enabled).toBeDefined();
    expect(body.realDataIngestion.slackEnabled).toBeDefined();
    expect(body.realDataIngestion.integrationSecretKeyConfigured).toBeDefined();
    expect(body.featureFlags.hideDemoDataFromAsk).toBeDefined();
    expect(body.requiredEnv.DATABASE_URL).toBeDefined();
    expect(body.deployment.appDomain).toBe("app.signal-nerve.com");
    expect(body.readiness.databaseReady).toBeDefined();
    expect(body.readiness.authReady).toBeDefined();
    expect(body.readiness.aiReady).toBeDefined();
    expect(body.readiness.checklist.strongAuthPasswordSet).toBeDefined();
    expect(body.readiness.checklist.aiProviderConfigured).toBeDefined();
    expect(body.readiness.checklist.integrationSecretKeyConfigured).toBeDefined();
    expect(Array.isArray(body.warnings)).toBe(true);
  });
});
