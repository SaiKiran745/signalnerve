import { describe, expect, it } from "vitest";
import { chunkArtifact } from "./chunking";
import type { SourceArtifact } from "@/types/company-brain";

const artifact: SourceArtifact = {
  id: "artifact_1",
  organizationId: "org_1",
  sourceConnectionId: "connection_1",
  sourceType: "NOTION",
  externalId: "notion_1",
  title: "Long planning note",
  body: "A".repeat(1500),
  author: "Product",
  createdAt: "2026-05-25T10:00:00.000Z",
  updatedAt: "2026-05-25T10:00:00.000Z",
  url: "https://notion.example.com/note",
  kind: "DOCUMENT",
  metadata: {},
  permissions: {
    visibility: "organization",
    allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
    allowedUserIds: [],
  },
  ingestionStatus: "pending",
  confidence: "medium",
};

describe("artifact chunking", () => {
  it("chunks long artifacts with stable sequence metadata", () => {
    const chunks = chunkArtifact(artifact, { chunkSize: 500, overlap: 50 });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.sequence).toBe(0);
    expect(chunks[1]?.startOffset).toBe(450);
  });
});
