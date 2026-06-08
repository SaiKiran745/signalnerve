import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../../../middleware";
import { listInMemoryAuditEvents, recordAuditEvent } from "@/server/audit/audit-log";
import {
  createPasswordSession,
  createSessionCookie,
  getAuthPasswordReadiness,
  getRequestSession,
} from "./session";

describe("auth foundation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("builds a real request session from trusted identity headers", async () => {
    const previousRepository = process.env.MEMORY_REPOSITORY;
    process.env.MEMORY_REPOSITORY = "file";
    const request = new Request("http://localhost/api/auth/session", {
      headers: {
        "x-company-brain-user-id": "real-user",
        "x-company-brain-org-id": "real-org",
        "x-company-brain-email": "real@example.com",
        "x-company-brain-role": "admin",
      },
    });
    const user = getRequestSession(request);
    const before = listInMemoryAuditEvents().length;
    await recordAuditEvent(user, {
      action: "PERMISSION_CHECKED",
      subjectType: "AuthTest",
      metadata: { source: "trusted-header" },
    });

    expect(user.id).toBe("real-user");
    expect(user.organizationId).toBe("real-org");
    expect(user.role).toBe("ADMIN");
    expect(user.authProvider).toBe("trusted-header");
    expect(listInMemoryAuditEvents()[before]?.actorUserId).toBe("real-user");
    process.env.MEMORY_REPOSITORY = previousRepository;
  });

  it("protects app routes when auth is required", () => {
    const previousAuthMode = process.env.AUTH_MODE;
    process.env.AUTH_MODE = "required";
    const response = middleware(new NextRequest("http://localhost/ask"));
    process.env.AUTH_MODE = previousAuthMode;

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/demo");
  });

  it("reads signed cookie sessions for real login state", () => {
    vi.stubEnv("NODE_ENV", "development");
    const user = createPasswordSession({
      email: "partner@example.com",
      password: process.env.AUTH_PASSWORD ?? "company-brain-dev",
      organizationId: "partner-org",
      role: "admin",
    });
    const cookie = createSessionCookie(user);
    const session = getRequestSession(
      new Request("http://localhost/api/auth/session", {
        headers: { cookie },
      }),
    );

    expect(session.email).toBe("partner@example.com");
    expect(session.organizationId).toBe("partner-org");
    expect(session.role).toBe("ADMIN");
    expect(session.authProvider).toBe("environment");
  });

  it("allows the default password only in local development", () => {
    vi.stubEnv("NODE_ENV", "development");
    const previousPassword = process.env.AUTH_PASSWORD;
    delete process.env.AUTH_PASSWORD;

    try {
      const user = createPasswordSession({
        email: "local@example.com",
        password: "company-brain-dev",
        organizationId: "local-org",
        role: "admin",
      });

      expect(user.email).toBe("local@example.com");
      expect(getAuthPasswordReadiness().ready).toBe(true);
    } finally {
      process.env.AUTH_PASSWORD = previousPassword;
    }
  });

  it("blocks missing or default auth password in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const previousPassword = process.env.AUTH_PASSWORD;
    delete process.env.AUTH_PASSWORD;

    try {
      expect(getAuthPasswordReadiness().ready).toBe(false);
      expect(() =>
        createPasswordSession({
          email: "partner@example.com",
          password: "company-brain-dev",
          organizationId: "partner-org",
          role: "admin",
        }),
      ).toThrow("Production authentication is not configured.");
    } finally {
      process.env.AUTH_PASSWORD = previousPassword;
    }

    vi.stubEnv("AUTH_PASSWORD", "company-brain-dev");
    expect(getAuthPasswordReadiness().ready).toBe(false);
  });
});
