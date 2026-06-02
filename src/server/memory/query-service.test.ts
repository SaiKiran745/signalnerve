import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getPlaceholderSession } from "@/server/auth/session";
import { syncAllSources } from "./ingestion-service";
import { answerCompanyMemoryQuestion } from "./query-service";
import { createFileMemoryRepository, resetMemoryStore, setMemoryRepository } from "./store";

describe("company memory query service", () => {
  beforeEach(async () => {
    process.env.MEMORY_REPOSITORY = "file";
    setMemoryRepository(
      createFileMemoryRepository(path.join("/tmp", "company-brain-query-test.json")),
    );
    await resetMemoryStore(getPlaceholderSession());
  });

  it("answers with citations from ingested demo memory", async () => {
    const user = getPlaceholderSession();
    await syncAllSources(user);

    const result = await answerCompanyMemoryQuestion({
      user,
      question: "What changed in the product roadmap?",
    });

    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.answer).toContain("Based on the retrieved company memory");
    expect(result.retrievedEvidence.length).toBeGreaterThan(0);
  });
});
