import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../../../middleware";
import { listInMemoryAuditEvents, recordAuditEvent } from "@/server/audit/audit-log";
import { createPasswordSession, createSessionCookie, getRequestSession } from "./session";

describe("auth foundation", () => {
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
});
