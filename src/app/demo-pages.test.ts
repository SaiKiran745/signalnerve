import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("YC demo and pitch surfaces", () => {
  it("keeps demo, pitch, and script pages present", () => {
    const root = process.cwd();

    expect(fs.readFileSync(path.join(root, "src/app/demo/page.tsx"), "utf8")).toContain(
      "Run the SignalNerve loop",
    );
    expect(fs.readFileSync(path.join(root, "src/app/pitch/page.tsx"), "utf8")).toContain("Problem");
    expect(fs.readFileSync(path.join(root, "src/app/proof/page.tsx"), "utf8")).toContain(
      "First Workspace Proof",
    );
    expect(fs.readFileSync(path.join(root, "src/app/qa/page.tsx"), "utf8")).toContain(
      "GitHub ingestion quality",
    );
    expect(fs.readFileSync(path.join(root, "src/app/trust/page.tsx"), "utf8")).toContain(
      "Understand how SignalNerve protects data",
    );
    expect(fs.readFileSync(path.join(root, "docs/DEMO_SCRIPT.md"), "utf8")).toContain(
      "2-minute demo",
    );
    expect(fs.readFileSync(path.join(root, "docs/DEPLOYMENT_READINESS.md"), "utf8")).toContain(
      "Vercel checklist",
    );
    expect(fs.readFileSync(path.join(root, "docs/YC_APPLICATION_DRAFT.md"), "utf8")).toContain(
      "Company one-liner",
    );
    expect(fs.readFileSync(path.join(root, "docs/TRUST_AND_SECURITY.md"), "utf8")).toContain(
      "SignalNerve Trust and Security",
    );
    expect(fs.readFileSync(path.join(root, "docs/INCIDENT_RESPONSE.md"), "utf8")).toContain(
      "Incident Response",
    );
    expect(fs.readFileSync(path.join(root, "docs/SUBPROCESSORS.md"), "utf8")).toContain(
      "Subprocessors",
    );
    expect(fs.readFileSync(path.join(root, "package.json"), "utf8")).toContain("eval:retrieval");
    expect(fs.readFileSync(path.join(root, "package.json"), "utf8")).toContain("eval:github");
  });
});
