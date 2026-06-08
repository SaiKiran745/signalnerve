import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

describe("login API production auth behavior", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns a safe configuration error when production uses the default password", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_PASSWORD", "company-brain-dev");

    const response = await POST(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "founder@example.com",
          password: "company-brain-dev",
          organizationId: "local-org",
          role: "admin",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      ok: false,
      error: "Authentication is not configured for production.",
    });
  });
});
