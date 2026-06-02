/* global console, fetch, process */

import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

loadDotEnv();

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required for smoke:postgres.");
}

if ((process.env.MEMORY_REPOSITORY ?? "prisma") !== "prisma") {
  throw new Error("smoke:postgres must run with MEMORY_REPOSITORY=prisma.");
}

const prisma = new PrismaClient();

try {
  const demo = await post(`${appUrl}/api/demo/run`);

  if (!demo.commandCenter?.demoNarrative?.detected) {
    throw new Error("Expected demo mode to return an operating narrative.");
  }

  const workflows = await get(`${appUrl}/api/workflows`);
  const alerts = await get(`${appUrl}/api/alerts`);
  const risks = await get(`${appUrl}/api/risks`);
  const reports = await get(`${appUrl}/api/reports`);
  const actions = await get(`${appUrl}/api/actions`);

  if (!Array.isArray(workflows.runs) || workflows.runs.length === 0) {
    throw new Error("Expected demo mode to persist at least one workflow run.");
  }

  if (!Array.isArray(actions.actions) || actions.actions.length === 0) {
    throw new Error("Expected proposed actions to be generated.");
  }

  const action = actions.actions.find(
    (item) => item.status === "pending_approval" && item.evidence?.length > 0,
  );

  if (!action) {
    throw new Error("Expected at least one evidence-backed proposed action.");
  }

  const approved = await patch(`${appUrl}/api/actions/${action.id}`, {
    transition: "approve",
    reason: "Smoke test approval.",
  });

  if (approved.action?.status !== "approved") {
    throw new Error("Expected approved action status.");
  }

  const executed = await patch(`${appUrl}/api/actions/${action.id}`, {
    transition: "execute",
  });

  if (executed.action?.status !== "executed") {
    throw new Error("Expected executed action status.");
  }

  const answer = await post(`${appUrl}/api/memory/query`, {
    question: "What should I focus on today?",
  });

  if (!Array.isArray(answer.citations) || answer.citations.length === 0) {
    throw new Error("Expected operating answer to include citations.");
  }

  if (!Array.isArray(answer.relatedActions) || answer.relatedActions.length === 0) {
    throw new Error("Expected operating answer to include related actions.");
  }

  if (!Array.isArray(alerts.alerts) || alerts.alerts.length === 0) {
    throw new Error("Expected intelligence alerts to be generated.");
  }

  if (!Array.isArray(risks.risks) || risks.risks.length === 0) {
    throw new Error("Expected risk scores to be generated.");
  }

  if (!Array.isArray(reports.reports) || reports.reports.length === 0) {
    throw new Error("Expected weekly operating report to be generated.");
  }

  if (!workflows.runs[0]?.steps?.every((step) => step.evidence.length > 0)) {
    throw new Error("Expected every workflow step to include evidence.");
  }

  const counts = {
    sourceConnections: await prisma.sourceConnection.count(),
    sourceArtifacts: await prisma.sourceArtifact.count(),
    artifactChunks: await prisma.artifactChunk.count(),
    embeddingRecords: await prisma.embeddingRecord.count(),
    queries: await prisma.query.count(),
    queryResults: await prisma.queryResult.count(),
    auditLogs: await prisma.auditLog.count(),
    graphNodes: await prisma.graphNode.count(),
    graphEdges: await prisma.graphEdge.count(),
    graphEvidence: await prisma.graphEvidence.count(),
    operatingReports: await prisma.operatingReport.count(),
    operatingReportSections: await prisma.operatingReportSection.count(),
    operatingReportEvidence: await prisma.operatingReportEvidence.count(),
    intelligenceAlerts: await prisma.intelligenceAlert.count(),
    intelligenceAlertEvidence: await prisma.intelligenceAlertEvidence.count(),
    riskScores: await prisma.riskScore.count(),
    proposedActions: await prisma.proposedAction.count(),
    proposedActionEvidence: await prisma.proposedActionEvidence.count(),
    actionApprovals: await prisma.actionApproval.count(),
    actionExecutions: await prisma.actionExecution.count(),
    operatingWorkflows: await prisma.operatingWorkflow.count(),
    operatingWorkflowRuns: await prisma.operatingWorkflowRun.count(),
    operatingWorkflowSteps: await prisma.operatingWorkflowStep.count(),
    operatingWorkflowEvidence: await prisma.operatingWorkflowEvidence.count(),
    workflowRunActions: await prisma.workflowRunAction.count(),
  };

  for (const [name, count] of Object.entries(counts)) {
    if (count <= 0) {
      throw new Error(`Expected ${name} to persist in Postgres, got ${count}.`);
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        appUrl,
        counts,
        citationCount: answer.citations.length,
        alertCount: alerts.alerts.length,
        riskCount: risks.risks.length,
        actionCount: actions.actions.length,
        executedActionId: executed.action.id,
        reportId: reports.reports[0].id,
        workflowRunId: workflows.runs[0].id,
        demoNarrative: demo.commandCenter.demoNarrative,
      },
      null,
      2,
    ),
  );
} finally {
  await prisma.$disconnect();
}

async function get(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

async function post(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

async function patch(url, body) {
  const response = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

function loadDotEnv() {
  if (!fs.existsSync(".env")) {
    return;
  }

  const lines = fs.readFileSync(".env", "utf8").split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const equalsIndex = trimmed.indexOf("=");

    if (equalsIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, equalsIndex);
    const rawValue = trimmed.slice(equalsIndex + 1);
    const value = rawValue.replace(/^["']|["']$/g, "");
    process.env[key] = process.env[key] ?? value;
  }
}
