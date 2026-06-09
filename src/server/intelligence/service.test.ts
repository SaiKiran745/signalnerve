import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { listInMemoryAuditEvents } from "@/server/audit/audit-log";
import { createFileGraphRepository, setGraphRepository } from "@/server/graph/repository";
import { extractOperationalGraph } from "@/server/graph/extraction-service";
import {
  createFileMemoryRepository,
  resetMemoryStore,
  setMemoryRepository,
  upsertArtifacts,
} from "@/server/memory/store";
import { syncAllSources } from "@/server/memory/ingestion-service";
import { createFileIntelligenceRepository, setIntelligenceRepository } from "./repository";
import {
  answerIntelligenceQuestion,
  generateIntelligenceAlerts,
  generateWeeklyOperatingReport,
  recalculateRiskScores,
  recordAlertFeedback,
  updateAlertStatus,
} from "./service";

describe("closed-loop intelligence", () => {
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
    await resetMemoryStore(getPlaceholderSession());
  });

  it("generates report sections with traceable evidence", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);

    const report = await generateWeeklyOperatingReport(user);

    expect(report.sections.map((section) => section.title)).toEqual([
      "What shipped",
      "What changed",
      "Key decisions",
      "Blocked work",
      "Repeated customer pain",
      "Unresolved promises",
      "High-risk customers/projects",
      "Suggested next actions",
    ]);
    expect(report.sections.every((section) => section.evidence.length > 0)).toBe(true);
    expect(
      report.sections
        .flatMap((section) => section.evidence)
        .every((evidence) => evidence.sourceArtifactId),
    ).toBe(true);
  });

  it("generates deduplicated evidence-backed alerts and status changes", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);

    const firstRun = await generateIntelligenceAlerts(user);
    const secondRun = await generateIntelligenceAlerts(user);
    const promiseAlert = firstRun.find((alert) => alert.type === "CUSTOMER_PROMISE_WITHOUT_TASK");

    expect(firstRun.length).toBeGreaterThanOrEqual(8);
    expect(secondRun).toHaveLength(firstRun.length);
    expect(firstRun.every((alert) => alert.evidence.length > 0)).toBe(true);
    expect(promiseAlert?.title).toContain("Globex");

    const updated = promiseAlert
      ? await updateAlertStatus({ user, alertId: promiseAlert.id, status: "acknowledged" })
      : undefined;

    expect(updated?.status).toBe("acknowledged");
  });

  it("stores feedback and uses it to tune future alert confidence", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);
    const alerts = await generateIntelligenceAlerts(user);
    const alert = alerts.find((item) => item.type === "DECISION_WITHOUT_NEXT_ACTION");

    expect(alert).toBeDefined();
    await recordAlertFeedback({
      user,
      alertId: alert?.id ?? "",
      feedback: { useful: false, correct: false },
    });

    const regenerated = await generateIntelligenceAlerts(user);
    const tuned = regenerated.find((item) => item.id === alert?.id);

    expect(tuned?.feedback.length).toBeGreaterThan(0);
    expect(tuned?.confidence ?? 1).toBeLessThan(alert?.confidence ?? 0);
  });

  it("calculates explainable risk scores", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);
    await generateIntelligenceAlerts(user);

    const risks = await recalculateRiskScores(user);

    expect(risks.length).toBeGreaterThan(0);
    expect(risks.some((risk) => risk.type === "customer" && risk.level === "high")).toBe(true);
    expect(risks.every((risk) => risk.reason && risk.evidence.length > 0)).toBe(true);
  });

  it("answers closed-loop intelligence questions with citations", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);

    const answer = await answerIntelligenceQuestion(user, "What needs my attention?");

    expect(answer?.answer).toContain("closed-loop intelligence");
    expect(answer?.citations.length).toBeGreaterThan(0);
    expect(answer?.evidenceLabel).toContain("Closed-loop");
  });

  it("does not create alerts without evidence", async () => {
    const user = getPlaceholderSession();

    const alerts = await generateIntelligenceAlerts(user);

    expect(alerts).toEqual([]);
  });

  it("creates a real Slack blocker alert when no GitHub work is linked", async () => {
    const user = getPlaceholderSession();
    await upsertArtifacts([
      {
        id: "slack_blocker_without_github",
        organizationId: user.organizationId,
        sourceConnectionId: "connection_slack",
        sourceType: "SLACK",
        externalId: "slack-blocker",
        title: "#engineering: Rollout blocker",
        body: "engineering-lead: Blocker this week: rollout is stuck on retry telemetry ownership.",
        author: "eng-lead",
        createdAt: "2026-05-31T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
        url: "https://slack.example/archives/C1/p1",
        kind: "MESSAGE",
        metadata: {
          dataMode: "real",
          integrationMode: "real",
          artifactKind: "slack_blocker_candidate",
          workspaceName: "SignalNerve",
          channelName: "engineering",
          authorDisplayName: "eng-lead",
        },
        permissions: {
          visibility: "organization",
          allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
          allowedUserIds: [],
        },
        ingestionStatus: "ingested",
        confidence: "high",
      },
    ]);
    await extractOperationalGraph(user);

    const alerts = await generateIntelligenceAlerts(user);
    const slackAlert = alerts.find((alert) => alert.title.includes("no linked GitHub work"));

    expect(slackAlert).toBeDefined();
    expect(slackAlert?.evidence.length).toBeGreaterThan(0);
    expect(slackAlert?.suggestedAction).toContain("GitHub issue");
  });

  it("writes audit logs for report, alert, risk, status, feedback, and query events", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);
    const before = listInMemoryAuditEvents().length;
    await generateWeeklyOperatingReport(user);
    const alerts = await generateIntelligenceAlerts(user);
    await recalculateRiskScores(user);
    await answerIntelligenceQuestion(user, "Which customer promises are at risk?");
    await updateAlertStatus({ user, alertId: alerts[0]?.id ?? "", status: "resolved" });
    await recordAlertFeedback({
      user,
      alertId: alerts[0]?.id ?? "",
      feedback: { useful: true, correct: true, actionTaken: true, resolved: true },
    });

    const actions = listInMemoryAuditEvents()
      .slice(before)
      .map((event) => event.action);

    expect(actions).toContain("OPERATING_REPORT_GENERATED");
    expect(actions).toContain("INTELLIGENCE_ALERTS_GENERATED");
    expect(actions).toContain("RISK_SCORES_RECALCULATED");
    expect(actions).toContain("INTELLIGENCE_QUERY_ANSWERED");
    expect(actions).toContain("ALERT_STATUS_CHANGED");
    expect(actions).toContain("ALERT_FEEDBACK_RECORDED");
  });
});
