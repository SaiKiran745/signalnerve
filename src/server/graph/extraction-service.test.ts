import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { syncAllSources } from "@/server/memory/ingestion-service";
import {
  createFileMemoryRepository,
  resetMemoryStore,
  setMemoryRepository,
  upsertArtifacts,
} from "@/server/memory/store";
import { answerGraphQuestion } from "./query-service";
import { createFileGraphRepository, setGraphRepository } from "./repository";
import {
  extractOperationalGraph,
  getDemoGraphChain,
  getGraphEntityDetail,
  getGraphSnapshot,
} from "./extraction-service";

describe("operational graph extraction", () => {
  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random()}`;
    process.env.MEMORY_REPOSITORY = "file";
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", `company-brain-memory-${suffix}.json`)),
    );
    setGraphRepository(
      createFileGraphRepository(path.join("/tmp", `company-brain-graph-${suffix}.json`)),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("creates deduplicated nodes, edges, and evidence from demo artifacts", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);
    await extractOperationalGraph(user);

    const graph = await getGraphSnapshot(user);
    const acmeNodes = graph.nodes.filter(
      (node) => node.type === "Customer" && node.name === "Acme",
    );
    const customerFeatureEdges = graph.edges.filter(
      (edge) => edge.type === "CUSTOMER_REQUESTED_FEATURE",
    );

    expect(acmeNodes).toHaveLength(1);
    expect(customerFeatureEdges.length).toBeGreaterThan(0);
    expect(graph.evidence.every((evidence) => evidence.sourceArtifactId)).toBe(true);
  });

  it("exposes entity detail and the required demo chain", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);

    const chain = await getDemoGraphChain(user);
    const acme = chain.find((step) => step.node.name === "Acme");
    const detail = acme ? await getGraphEntityDetail(user, acme.node.id) : undefined;

    expect(chain.map((step) => step.node.type)).toEqual([
      "Customer",
      "FeatureRequest",
      "Meeting",
      "Decision",
      "Task",
      "Issue",
      "CodeChange",
    ]);
    expect(detail?.connectedEdges.length).toBeGreaterThan(0);
  });

  it("answers graph questions with citations", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);
    await extractOperationalGraph(user);

    const answer = await answerGraphQuestion(
      user,
      "Which promises were made to customers but not linked to tasks?",
    );

    expect(answer?.citations.length).toBeGreaterThan(0);
    expect(answer?.answer).toContain("operational graph");
  });

  it("extracts useful graph nodes and edges from real GitHub-shaped artifacts", async () => {
    const user = getPlaceholderSession();
    await upsertArtifacts([
      {
        id: "github_pr_77",
        organizationId: user.organizationId,
        sourceConnectionId: "connection_github",
        sourceType: "GITHUB",
        externalId: "acme/app#77",
        title: "Fix export timeout",
        body: "Pull request #77 in acme/app\nState: open\nFixes #42 by streaming CSV exports.",
        author: "octo",
        createdAt: "2026-05-31T00:00:00.000Z",
        updatedAt: "2026-06-01T00:00:00.000Z",
        url: "https://github.com/acme/app/pull/77",
        kind: "PULL_REQUEST",
        metadata: {
          repository: "acme/app",
          number: 77,
          isPullRequest: true,
          labels: ["bugfix"],
          assignees: ["sai"],
          linkedReferences: [42],
          integrationMode: "real",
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
    const graph = await getGraphSnapshot(user);

    expect(
      graph.nodes.some((node) => node.type === "CodeChange" && node.name.includes("PR #77")),
    ).toBe(true);
    expect(graph.nodes.some((node) => node.type === "Issue" && node.name === "Issue #42")).toBe(
      true,
    );
    expect(graph.edges.some((edge) => edge.type === "ISSUE_LINKED_TO_CODE_CHANGE")).toBe(true);
  });
});
