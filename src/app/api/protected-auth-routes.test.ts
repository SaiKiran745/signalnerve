import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as commandCenterGET } from "./command-center/route";
import { POST as demoRunPOST } from "./demo/run/route";
import { getCommandCenterSummary, runCompanyBrainDemo } from "@/server/operating/service";

vi.mock("@/server/operating/service", () => ({
  getCommandCenterSummary: vi.fn(async () => ({
    health: {
      score: 91,
      label: "healthy",
      summary: "Ready.",
    },
    activeAlerts: [],
    highestRisks: [],
    pendingActions: [],
    recentExecutedActions: [],
    latestReport: undefined,
    recentDecisions: [],
    blockedProjects: [],
    unresolvedPromises: [],
    repeatedCustomerIssues: [],
    recommendedNextActions: [],
    activity: [],
    demoNarrative: {
      captured: "captured",
      memory: "memory",
      graph: "graph",
      detected: "detected",
      proposed: "proposed",
      audited: "audited",
    },
  })),
  runCompanyBrainDemo: vi.fn(async () => ({
    health: {
      score: 91,
      label: "healthy",
      summary: "Ready.",
    },
    activeAlerts: [],
    highestRisks: [],
    pendingActions: [],
    recentExecutedActions: [],
    latestReport: undefined,
    recentDecisions: [],
    blockedProjects: [],
    unresolvedPromises: [],
    repeatedCustomerIssues: [],
    recommendedNextActions: [],
    activity: [],
    demoNarrative: {
      captured: "captured",
      memory: "memory",
      graph: "graph",
      detected: "detected",
      proposed: "proposed",
      audited: "audited",
    },
  })),
}));

describe("protected API auth behavior", () => {
  const previousAuthMode = process.env.AUTH_MODE;

  beforeEach(() => {
    process.env.AUTH_MODE = "required";
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env.AUTH_MODE = previousAuthMode;
  });

  it("returns 401 JSON for unauthenticated /api/command-center", async () => {
    const response = await commandCenterGET(new Request("http://localhost/api/command-center"));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ ok: false, error: "Authentication required" });
  });

  it("returns 401 JSON for unauthenticated /api/demo/run", async () => {
    const response = await demoRunPOST(
      new Request("http://localhost/api/demo/run", { method: "POST" }),
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ ok: false, error: "Authentication required" });
  });

  it("allows authenticated users to call /api/command-center", async () => {
    const response = await commandCenterGET(authenticatedRequest("ADMIN"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.commandCenter.health.score).toBe(91);
    expect(getCommandCenterSummary).toHaveBeenCalledOnce();
  });

  it.each(["ADMIN", "OPERATOR"])(
    "allows authenticated %s users to run /api/demo/run",
    async (role) => {
      const response = await demoRunPOST(authenticatedRequest(role, "POST"));
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.commandCenter.health.score).toBe(91);
      expect(runCompanyBrainDemo).toHaveBeenCalledOnce();
    },
  );
});

function authenticatedRequest(role: string, method = "GET") {
  return new Request("http://localhost/api/test", {
    method,
    headers: {
      "x-company-brain-user-id": `user-${role.toLowerCase()}`,
      "x-company-brain-org-id": "org-test",
      "x-company-brain-email": `${role.toLowerCase()}@example.com`,
      "x-company-brain-role": role,
    },
  });
}
