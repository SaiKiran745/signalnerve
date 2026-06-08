import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptIntegrationSecret,
  encryptedTokenConfig,
  encryptIntegrationSecret,
  integrationSecretProductionReady,
  integrationSecretWarnings,
  readServerIntegrationToken,
  redactIntegrationConfig,
} from "./integration-secrets";

describe("integration secret storage", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("encrypts tokens before storage and decrypts only server-side", () => {
    vi.stubEnv("INTEGRATION_SECRET_KEY", "test-secret-key");

    const encrypted = encryptIntegrationSecret("ghp_real_token");

    expect(encrypted).toMatch(/^enc:v1:/);
    expect(encrypted).not.toContain("ghp_real_token");
    expect(decryptIntegrationSecret(encrypted)).toBe("ghp_real_token");
  });

  it("redacts encrypted and plaintext tokens from client config", () => {
    vi.stubEnv("INTEGRATION_SECRET_KEY", "test-secret-key");
    const config = {
      repository: "acme/app",
      ...encryptedTokenConfig("ghp_real_token"),
    };

    const redacted = redactIntegrationConfig(config);

    expect(JSON.stringify(redacted)).not.toContain("ghp_real_token");
    expect(JSON.stringify(redacted)).not.toContain(String(config.encryptedToken));
    expect(redacted.token).toBe("[redacted]");
    expect(redacted.tokenStorage).toBe("encrypted");
  });

  it("warns when production is missing the integration secret key", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("INTEGRATION_SECRET_KEY", "");

    expect(integrationSecretProductionReady()).toBe(false);
    expect(integrationSecretWarnings()[0]).toContain("INTEGRATION_SECRET_KEY is missing");
  });

  it("supports legacy plaintext tokens without returning them to client responses", async () => {
    vi.stubEnv("MEMORY_REPOSITORY", "file");
    const token = await readServerIntegrationToken({
      connectionId: "connection_github",
      organizationId: "local-org",
      provider: "GITHUB",
      config: { token: "legacy-token", hasToken: true },
    });
    const redacted = redactIntegrationConfig({ token: "legacy-token", hasToken: true });

    expect(token).toBe("legacy-token");
    expect(redacted.token).toBe("[redacted]");
    expect(JSON.stringify(redacted)).not.toContain("legacy-token");
  });
});
