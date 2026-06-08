import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

const forbiddenRuntimeTerms = [
  "Phase 8A",
  "Postgres persistence active",
  "Prisma",
  "DATABASE_URL",
  "storage mode",
  "pgvector",
  "demo/dev auth",
  "migration",
  "deterministic rules",
];

const normalPageFiles = [
  "src/app/page.tsx",
  "src/app/login/page.tsx",
  "src/app/command-center/page.tsx",
  "src/app/ask/page.tsx",
  "src/app/sources/page.tsx",
  "src/app/intelligence/page.tsx",
  "src/app/actions/page.tsx",
  "src/app/workflows/page.tsx",
  "src/app/trust/page.tsx",
  "src/app/settings/page.tsx",
  "src/app/proof/page.tsx",
  "src/components/command-center.tsx",
  "src/components/ask-company-memory.tsx",
  "src/components/sources-control-panel.tsx",
  "src/components/actions-control-panel.tsx",
  "src/components/graph-explorer.tsx",
];

describe("premium production UX", () => {
  it("renders a clean public landing page without internal status labels", () => {
    const page = read("src/app/page.tsx");
    const premiumUi = read("src/components/premium-ui.tsx");

    expect(page).toContain("The Operating System For Your Company");
    expect(page).toContain("PublicNav");
    expect(premiumUi).toContain("Log in");
    expect(page).toContain("Get Started");
    expect(page).toContain("Connect Sources");
    expect(page).toContain("Product previews");
    expect(page).not.toContain("Phase 8A");
    expect(page).not.toContain("Postgres persistence active");
  });

  it("renders the login page as a premium product surface", () => {
    const loginPage = read("src/app/login/page.tsx");
    const loginForm = read("src/components/login-form.tsx");

    expect(loginPage).toContain("Read-only first. Evidence-backed. Human-approved actions.");
    expect(loginPage).toContain("Back to overview");
    expect(loginForm).toContain("Sign in to SignalNerve");
    expect(loginForm).toContain("Access sources, intelligence, approvals, and audit history.");
    expect(loginForm).toContain("showDevDefaults");
    expect(loginPage).toContain("getAuthPasswordReadiness");
    expect(loginForm).not.toContain("AUTH_PASSWORD");
  });

  it("keeps command center focused on operating attention", () => {
    const layout = read("src/app/layout.tsx");
    const commandCenter = read("src/components/command-center.tsx");

    expect(layout).toContain("Command Center");
    expect(commandCenter).toContain("Company Health Score");
    expect(commandCenter).toContain("Recommended next actions");
    expect(layout).not.toContain("storage mode");
    expect(layout).not.toContain("Postgres persistence active");
  });

  it("does not expose internal runtime text on normal user pages", () => {
    const combined = normalPageFiles.map(read).join("\n");

    for (const term of forbiddenRuntimeTerms) {
      expect(combined).not.toContain(term);
    }
  });

  it("keeps runtime details in developer settings only", () => {
    const settings = read("src/app/settings/page.tsx");

    expect(settings).toContain("Developer");
    expect(settings).toContain("Runtime details");
    expect(settings).toContain("developerStatus");
  });

  it("uses the route-aware app frame for public and app shells", () => {
    const frame = read("src/components/app-frame.tsx");
    const layout = read("src/app/layout.tsx");

    expect(frame).toContain("public-shell");
    expect(frame).toContain('pathname === "/"');
    expect(frame).toContain('pathname === "/login"');
    expect(layout).toContain("demoMode");
    expect(layout).toContain("developerStatus");
    expect(layout).toContain("publicLanding");
  });

  it("renders source onboarding and ask suggestions", () => {
    const sources = read("src/components/sources-control-panel.tsx");

    expect(sources).toContain("GitHub workspace setup");
    expect(sources).toContain("SaiKiran745/signalnerve");
    expect(sources).toContain("Choose sync scope");
    expect(sources).toContain("Sync repo overview");
    expect(sources).toContain("Review sync quality");
    expect(sources).toContain("Ask about this repo");
    expect(sources).toContain("Security details");
    expect(sources).toContain("Use owner/repo format, for example SaiKiran745/signalnerve.");
    expect(read("src/components/ask-company-memory.tsx")).toContain("What changed this week?");
    expect(read("src/components/ask-company-memory.tsx")).toContain("Current repo");
    expect(read("src/components/ask-company-memory.tsx")).toContain("Real GitHub");
    expect(read("src/components/ask-company-memory.tsx")).toContain("Sync repo overview");
    expect(read("src/components/ask-company-memory.tsx")).toContain(
      "Sync issues and pull requests",
    );
    expect(read("src/components/ask-company-memory.tsx")).toContain("Answer ready ·");
    expect(read("src/components/ask-company-memory.tsx")).toContain("No citations yet");
  });

  it("shows real GitHub QA readiness labels", () => {
    const qa = read("src/app/qa/page.tsx");

    expect(qa).toContain("Real GitHub artifacts");
    expect(qa).toContain("Demo GitHub artifacts");
    expect(qa).toContain("Ask can use real GitHub");
    expect(qa).toContain("Walkthrough readiness checklist");
    expect(qa).toContain("Ask verification");
    expect(qa).toContain("Repo questions with real citations");
    expect(qa).toContain("Generated repo overview");
    expect(qa).toContain("Sample real GitHub artifacts");
    expect(qa).toContain("Repo overview");
    expect(qa).toContain("Missing requirements");
  });

  it("renders the proof page as a design partner walkthrough gate", () => {
    const proof = read("src/app/proof/page.tsx");

    expect(proof).toContain("Walkthrough gate");
    expect(proof).toContain("Founder walkthrough path");
    expect(proof).toContain("Ask verification");
    expect(proof).toContain("Real GitHub proof");
    expect(proof).toContain("Demo proof");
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
    expect(env).toContain("HIDE_DEMO_DATA_FROM_ASK");
  });

  it("keeps authenticated primary navigation focused", () => {
    const layout = read("src/app/layout.tsx");
    const primaryBlock = layout.slice(
      layout.indexOf("const primaryNavigation"),
      layout.indexOf("const secondaryNavigation"),
    );

    expect(primaryBlock).toContain("Command Center");
    expect(primaryBlock).toContain("Settings");
    for (const route of ["Login", "Memory", "Graph", "Activity", "Trust", "Demo", "Proof", "QA"]) {
      expect(primaryBlock).not.toContain(route);
    }
  });

  it("keeps the primary layout mobile-friendly", () => {
    const css = read("src/app/globals.css");

    expect(css).toContain("@media (max-width: 760px)");
    expect(css).toContain(".app-shell");
    expect(css).toContain(".public-shell");
    expect(css).toContain(".login-layout");
    expect(css).toContain("grid-template-columns: 1fr");
    expect(css).toContain(".hero-panel h1");
  });
});
