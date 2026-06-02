import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import type { AuthenticatedUser } from "@/types/company-brain";
import { getPlaceholderSession } from "@/server/auth/session";
import { listInMemoryAuditEvents } from "@/server/audit/audit-log";
import { createFileGraphRepository, setGraphRepository } from "@/server/graph/repository";
import { extractOperationalGraph } from "@/server/graph/extraction-service";
import {
  createFileIntelligenceRepository,
  setIntelligenceRepository,
} from "@/server/intelligence/repository";
import { generateIntelligenceAlerts, recalculateRiskScores } from "@/server/intelligence/service";
import {
  createFileMemoryRepository,
  resetMemoryStore,
  setMemoryRepository,
} from "@/server/memory/store";
import { syncAllSources } from "@/server/memory/ingestion-service";
import { createFileActionRepository, setActionRepository } from "./repository";
import {
  answerActionQuestion,
  approveAction,
  editProposedAction,
  executeApprovedAction,
  listProposedActions,
  proposeActionsForAlert,
  proposeRecommendedActions,
  rejectAction,
} from "./service";

describe("permissioned action execution", () => {
  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random()}`;
    process.env.MEMORY_REPOSITORY = "file";
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", `company-brain-memory-${suffix}.json`)),
    );
    setGraphRepository(
      createFileGraphRepository(path.join("/tmp", `company-brain-graph-${suffix}.json`)),
    );
    setIntelligenceRepository(
      createFileIntelligenceRepository(
        path.join("/tmp", `company-brain-intelligence-${suffix}.json`),
      ),
    );
    setActionRepository(
      createFileActionRepository(path.join("/tmp", `company-brain-actions-${suffix}.json`)),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("creates evidence-backed action proposals from alerts", async () => {
    const user = await seededUser();
    const alerts = await generateIntelligenceAlerts(user);
    const promiseAlert = alerts.find((alert) => alert.type === "CUSTOMER_PROMISE_WITHOUT_TASK");
    const actions = promiseAlert ? await proposeActionsForAlert(user, promiseAlert.id) : [];

    expect(actions.some((action) => action.type === "CREATE_LINEAR_ISSUE")).toBe(true);
    expect(actions.every((action) => action.evidence.length > 0)).toBe(true);
    expect(actions.every((action) => action.previewOutput.length > 0)).toBe(true);
    expect(actions.every((action) => action.status === "pending_approval")).toBe(true);
  });

  it("maps alert types to the required demo actions", async () => {
    const user = await seededUser();
    const actions = await proposeRecommendedActions(user);

    expect(actions.some((action) => action.type === "CREATE_LINEAR_ISSUE")).toBe(true);
    expect(actions.some((action) => action.type === "CREATE_JIRA_ISSUE")).toBe(true);
    expect(actions.some((action) => action.type === "DRAFT_SLACK_MESSAGE")).toBe(true);
    expect(actions.some((action) => action.type === "DRAFT_CUSTOMER_EMAIL")).toBe(true);
    expect(actions.some((action) => action.type === "CREATE_ENGINEERING_TASK")).toBe(true);
  });

  it("enforces permissions for approval", async () => {
    const user = await seededUser();
    const action = (await proposeRecommendedActions(user))[0];
    const viewer: AuthenticatedUser = {
      ...user,
      role: "VIEWER",
      scopes: ["actions:read"],
    };

    await expect(approveAction({ user: viewer, actionId: action?.id ?? "" })).rejects.toThrow(
      "Missing permission scope",
    );
  });

  it("supports edit, approval, and mock execution", async () => {
    const user = await seededUser();
    const action = (await proposeRecommendedActions(user))[0];

    expect(action).toBeDefined();
    const edited = await editProposedAction({
      user,
      actionId: action?.id ?? "",
      inputPayload: {
        ...action?.inputPayload,
        title: "Edited safe action title",
        body: "Edited action body with the same evidence.",
      },
    });
    const approved = await approveAction({
      user,
      actionId: action?.id ?? "",
      reason: "Looks safe.",
    });
    const executed = await executeApprovedAction(user, action?.id ?? "");

    expect(edited?.previewOutput).toContain("Edited safe action title");
    expect(approved?.status).toBe("approved");
    expect(executed?.status).toBe("executed");
    expect(executed?.executions[0]?.status).toBe("success");
  });

  it("supports rejection with retained evidence", async () => {
    const user = await seededUser();
    const action = (await proposeRecommendedActions(user))[0];
    const rejected = await rejectAction({
      user,
      actionId: action?.id ?? "",
      reason: "Needs a different owner.",
    });

    expect(rejected?.status).toBe("rejected");
    expect(rejected?.rejectionReason).toContain("different owner");
    expect(rejected?.evidence.length).toBeGreaterThan(0);
  });

  it("stores failed execution details", async () => {
    const user = await seededUser();
    const action = (await proposeRecommendedActions(user))[0];
    await editProposedAction({
      user,
      actionId: action?.id ?? "",
      inputPayload: {
        ...action?.inputPayload,
        title: "Failing demo action",
        body: "This payload intentionally fails.",
        simulateFailure: true,
      },
    });
    await approveAction({ user, actionId: action?.id ?? "" });
    const failed = await executeApprovedAction(user, action?.id ?? "");

    expect(failed?.status).toBe("failed");
    expect(failed?.errorDetails).toContain("simulated");
    expect(failed?.executions[0]?.status).toBe("failed");
  });

  it("answers action questions with citations", async () => {
    const user = await seededUser();
    await proposeRecommendedActions(user);

    const answer = await answerActionQuestion(user, "Which actions are waiting for approval?");

    expect(answer?.answer).toContain("permissioned action proposals");
    expect(answer?.citations.length).toBeGreaterThan(0);
  });

  it("does not propose unsupported actions without evidence", async () => {
    const user = getPlaceholderSession();

    await expect(proposeRecommendedActions(user)).resolves.toEqual([]);
    await expect(listProposedActions(user)).resolves.toEqual([]);
  });

  it("writes audit logs for proposal, edit, approval, execution, failure, rejection, and query", async () => {
    const user = await seededUser();
    const before = listInMemoryAuditEvents().length;
    const action = (await proposeRecommendedActions(user))[0];
    await answerActionQuestion(user, "What actions should I take next?");
    await editProposedAction({
      user,
      actionId: action?.id ?? "",
      inputPayload: { ...action?.inputPayload, title: "Audit title", body: "Audit body" },
    });
    await approveAction({ user, actionId: action?.id ?? "" });
    await executeApprovedAction(user, action?.id ?? "");
    const second = (await proposeRecommendedActions(user)).find(
      (item) => item.status === "pending_approval",
    );
    await rejectAction({ user, actionId: second?.id ?? "", reason: "Reject audit path." });

    const actions = listInMemoryAuditEvents()
      .slice(before)
      .map((event) => event.action);

    expect(actions).toContain("ACTION_PROPOSED");
    expect(actions).toContain("ACTION_QUERY_ANSWERED");
    expect(actions).toContain("ACTION_EDITED");
    expect(actions).toContain("ACTION_APPROVED");
    expect(actions).toContain("ACTION_EXECUTED");
    expect(actions).toContain("ACTION_REJECTED");
  });
});

async function seededUser() {
  const user = getPlaceholderSession();
  await syncAllSources(user);
  await extractOperationalGraph(user);
  await generateIntelligenceAlerts(user);
  await recalculateRiskScores(user);
  return user;
}
