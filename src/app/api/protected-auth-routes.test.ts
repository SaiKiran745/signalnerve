import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as actionsGET } from "./actions/route";
import { GET as commandCenterGET } from "./command-center/route";
import { POST as demoRunPOST } from "./demo/run/route";
import { POST as memoryQueryPOST } from "./memory/query/route";
import { GET as sourcesGET } from "./sources/route";
import { POST as githubPOST } from "./sources/github/route";
import { listProposedActions } from "@/server/actions/service";
import { answerCompanyMemoryQuestion } from "@/server/memory/query-service";
import { listConnections } from "@/server/memory/store";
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

vi.mock("@/server/actions/service", () => ({
  listProposedActions: vi.fn(async () => []),
  proposeRecommendedActions: vi.fn(async () => []),
}));

vi.mock("@/server/memory/query-service", () => ({
  answerCompanyMemoryQuestion: vi.fn(async () => ({
    answer: "Ready.",
    citations: [],
    confidence: "low",
    evidenceLabel: "Needs review",
  })),
}));

vi.mock("@/server/memory/store", () => ({
  listConnections: vi.fn(async () => []),
  listArtifactsForUser: vi.fn(async () => []),
}));

vi.mock("@/server/integrations/registry", () => ({
  listRegisteredAdapters: vi.fn(() => ["GITHUB"]),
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

  it.each([
    ["sources", () => sourcesGET(new Request("http://localhost/api/sources"))],
    ["actions", () => actionsGET(new Request("http://localhost/api/actions"))],
    [
      "ask",
      () =>
        memoryQueryPOST(
          new Request("http://localhost/api/memory/query", {
            method: "POST",
            body: JSON.stringify({ question: "What changed this week?" }),
          }),
        ),
    ],
  ])("returns 401 JSON for unauthenticated /api/%s", async (_name, callRoute) => {
    const response = await callRoute();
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

  it("allows authenticated users to load sources, ask, and actions", async () => {
    const sourcesResponse = await sourcesGET(authenticatedRequest("ADMIN"));
    const actionsResponse = await actionsGET(authenticatedRequest("ADMIN"));
    const askResponse = await memoryQueryPOST(
      authenticatedRequest(
        "ADMIN",
        "POST",
        JSON.stringify({ question: "What changed this week?" }),
      ),
    );

    expect(sourcesResponse.status).toBe(200);
    expect(actionsResponse.status).toBe(200);
    expect(askResponse.status).toBe(200);
    expect(listConnections).toHaveBeenCalledOnce();
    expect(listProposedActions).toHaveBeenCalledOnce();
    expect(answerCompanyMemoryQuestion).toHaveBeenCalledOnce();
  });

  it("returns friendly 400 JSON for invalid GitHub repo format", async () => {
    const response = await githubPOST(
      new Request("http://localhost/api/sources/github", {
        method: "POST",
        body: JSON.stringify({ repository: "not-a-repo", token: "redacted" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Use owner/repo format, for example SaiKiran745/signalnerve.");
  });
});

function authenticatedRequest(role: string, method = "GET", body?: BodyInit) {
  return new Request("http://localhost/api/test", {
    method,
    body,
    headers: {
      "Content-Type": "application/json",
      "x-company-brain-user-id": `user-${role.toLowerCase()}`,
      "x-company-brain-org-id": "org-test",
      "x-company-brain-email": `${role.toLowerCase()}@example.com`,
      "x-company-brain-role": role,
    },
  });
}
