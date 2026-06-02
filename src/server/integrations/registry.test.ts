import { describe, expect, it } from "vitest";
import { getIntegrationAdapter, listRegisteredAdapters } from "./registry";

describe("integration registry", () => {
  it("registers the GitHub adapter without pretending every provider exists", () => {
    expect(listRegisteredAdapters()).toEqual([
      "SLACK",
      "GITHUB",
      "LINEAR",
      "JIRA",
      "NOTION",
      "MEETING_TRANSCRIPT",
    ]);
  });

  it("returns source artifacts from the mock GitHub adapter", async () => {
    const adapter = getIntegrationAdapter("GITHUB");
    const result = await adapter.sync({
      id: "connection_1",
      organizationId: "org_1",
      sourceType: "GITHUB",
      displayName: "Engineering GitHub",
      config: {},
    });

    expect(result.artifacts).toHaveLength(3);
    expect(result.artifacts[0]?.url).toContain("github.com");
  });
});
