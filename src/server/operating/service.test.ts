import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { createFileActionRepository, setActionRepository } from "@/server/actions/repository";
import { proposeRecommendedActions } from "@/server/actions/service";
import { listInMemoryAuditEvents } from "@/server/audit/audit-log";
import { createFileGraphRepository, setGraphRepository } from "@/server/graph/repository";
import { extractOperationalGraph } from "@/server/graph/extraction-service";
import {
  createFileIntelligenceRepository,
  setIntelligenceRepository,
} from "@/server/intelligence/repository";
import {
  generateIntelligenceAlerts,
  listIntelligenceAlerts,
  recalculateRiskScores,
} from "@/server/intelligence/service";
import {
  createFileMemoryRepository,
  listArtifactsForUser,
  resetMemoryStore,
  setMemoryRepository,
} from "@/server/memory/store";
import { syncAllSources } from "@/server/memory/ingestion-service";
import { createFileOperatingRepository, setOperatingRepository } from "./repository";
import {
  ensureOperatingWorkflows,
  getCommandCenterSummary,
  getRoleOperatingView,
  getSettingsSummary,
  listActivity,
  runAgentTask,
  runCompanyBrainDemo,
  runWorkflow,
} from "./service";

describe("company command center operating layer", () => {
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
    setOperatingRepository(
      createFileOperatingRepository(path.join("/tmp", `company-brain-operating-${suffix}.json`)),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("generates workflows with evidence and linked actions", async () => {
    const user = await seededUser();
    const workflows = await ensureOperatingWorkflows(user);
    const run = await runWorkflow(user, "WEEKLY_LEADERSHIP_REVIEW");

    expect(workflows).toHaveLength(8);
    expect(run.steps.length).toBeGreaterThan(0);
    expect(run.evidence.length).toBeGreaterThan(0);
    expect(run.actions.length).toBeGreaterThan(0);
  });

  it("aggregates the command center from alerts, risks, actions, graph, reports, and activity", async () => {
    const user = await seededUser();
    await runWorkflow(user, "WEEKLY_LEADERSHIP_REVIEW");
    const summary = await getCommandCenterSummary(user);

    expect(summary.health.score).toBeGreaterThan(0);
    expect(summary.activeAlerts.length).toBeGreaterThan(0);
    expect(summary.highestRisks.length).toBeGreaterThan(0);
    expect(summary.pendingActions.length).toBeGreaterThan(0);
    expect(summary.activity.length).toBeGreaterThan(0);
  });

  it("selects role-specific operating data", async () => {
    const user = await seededUser();
    const product = await getRoleOperatingView(user, "product");
    const engineering = await getRoleOperatingView(user, "engineering");

    expect(product.priorities).toContain("roadmap evidence");
    expect(engineering.priorities).toContain("blocked work");
    expect(product.alerts.length + product.graphNodes.length).toBeGreaterThan(0);
    expect(engineering.alerts.length + engineering.graphNodes.length).toBeGreaterThan(0);
  });

  it("runs agent workspace tasks with citations and workflow evidence", async () => {
    const user = await seededUser();
    const result = await runAgentTask(user, "prepare_product_planning_brief");

    expect(result.answer).toContain("PRODUCT PLANNING");
    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.evidenceLabel).toContain("workflow evidence");
  });

  it("returns activity events and settings placeholders", async () => {
    const user = await seededUser();
    await runWorkflow(user, "CUSTOMER_RISK_REVIEW");
    const activity = await listActivity(user);
    const settings = getSettingsSummary(user);

    expect(activity.some((event) => event.action === "WORKFLOW_RUN_COMPLETED")).toBe(true);
    expect(settings.permissionPolicy.approval).toContain("approve");
    expect(settings.integrationMode).toContain("Demo/mock");
  });

  it("runs demo mode end to end", async () => {
    const user = getPlaceholderSession();
    const summary = await runCompanyBrainDemo(user);

    expect(summary.demoNarrative?.captured).toContain("demo artifacts");
    expect(summary.activeAlerts.length).toBeGreaterThan(0);
    expect(summary.pendingActions.length).toBeGreaterThan(0);
  });

  it("runs demo mode twice with alert evidence pointing at existing artifacts", async () => {
    const user = getPlaceholderSession();
    await runCompanyBrainDemo(user);
    await runCompanyBrainDemo(user);

    const artifactIds = new Set((await listArtifactsForUser(user)).map((artifact) => artifact.id));
    const alerts = await listIntelligenceAlerts(user);
    const evidence = alerts.flatMap((alert) => alert.evidence);

    expect(alerts.length).toBeGreaterThan(0);
    expect(evidence.length).toBeGreaterThan(0);
    expect(evidence.every((item) => artifactIds.has(item.sourceArtifactId))).toBe(true);
  });

  it("does not generate workflow claims without evidence", async () => {
    const user = getPlaceholderSession();

    await expect(runWorkflow(user, "WEEKLY_LEADERSHIP_REVIEW")).rejects.toThrow(
      "Insufficient evidence",
    );
  });

  it("writes audit logs for workflow and demo orchestration", async () => {
    const user = await seededUser();
    const before = listInMemoryAuditEvents().length;
    await runWorkflow(user, "SPRINT_PLANNING");
    await runCompanyBrainDemo(user);
    const actions = listInMemoryAuditEvents()
      .slice(before)
      .map((event) => event.action);

    expect(actions).toContain("WORKFLOW_RUN_CREATED");
    expect(actions).toContain("WORKFLOW_RUN_COMPLETED");
    expect(actions).toContain("DEMO_MODE_RUN");
  });
});

async function seededUser() {
  const user = getPlaceholderSession();
  await syncAllSources(user);
  await extractOperationalGraph(user);
  await generateIntelligenceAlerts(user);
  await recalculateRiskScores(user);
  await proposeRecommendedActions(user);
  return user;
}
