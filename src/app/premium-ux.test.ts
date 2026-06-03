import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("premium production UX", () => {
  it("renders a clean public landing page without internal status labels", () => {
    const page = read("src/app/page.tsx");

    expect(page).toContain("SignalNerve is the operating intelligence layer for AI-native teams.");
    expect(page).not.toContain("Phase 8A");
    expect(page).not.toContain("Postgres persistence active");
  });

  it("keeps command center focused on operating attention", () => {
    const layout = read("src/app/layout.tsx");
    const commandCenter = read("src/components/command-center.tsx");

    expect(layout).toContain("Command Center");
    expect(commandCenter).toContain("Risks need attention");
    expect(layout).not.toContain("storage mode");
    expect(layout).not.toContain("Postgres persistence active");
  });

  it("keeps runtime details in developer settings only", () => {
    const settings = read("src/app/settings/page.tsx");

    expect(settings).toContain("Developer");
    expect(settings).toContain("Runtime details");
    expect(settings).toContain("developerStatus");
  });

  it("renders source onboarding and ask suggestions", () => {
    expect(read("src/components/sources-control-panel.tsx")).toContain("Connect your first source");
    expect(read("src/components/sources-control-panel.tsx")).toContain("Security details");
    expect(read("src/components/ask-company-memory.tsx")).toContain("What changed this week?");
  });

  it("keeps trust page concise and avoids compliance overclaiming", () => {
    const trust = read("src/app/trust/page.tsx");

    expect(trust).toContain("Built toward SOC 2-ready controls. Not SOC 2 certified yet.");
    expect(trust).not.toContain("SOC 2 compliant");
  });

  it("adds production UX feature flags", () => {
    const env = read(".env.example");

    expect(env).toContain("ENABLE_DEMO_MODE");
    expect(env).toContain("ENABLE_DEVELOPER_STATUS");
    expect(env).toContain("ENABLE_PUBLIC_LANDING");
    expect(env).toContain("ENABLE_MOCK_ACTIONS");
  });
});
