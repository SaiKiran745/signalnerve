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
    expect(loginForm).toContain("NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL");
    expect(loginForm).toContain("founder@example.com");
    expect(loginForm).toContain("NEXT_PUBLIC_DEFAULT_WORKSPACE_ID");
    expect(loginForm).toContain("local-org");
    expect(loginForm).toContain("NEXT_PUBLIC_DEFAULT_ROLE");
    expect(loginForm).toContain("defaultValue={defaultRole}");
    expect(loginForm).toContain('type="password"');
    expect(loginForm).toContain('defaultValue=""');
    expect(loginForm).toContain("Enter the workspace password.");
    expect(loginForm).not.toContain("AUTH_PASSWORD");
    expect(loginForm).not.toContain("company-brain-dev");
    expect(loginPage).not.toContain("company-brain-dev");
  });

  it("keeps command center focused on operating attention", () => {
    const layout = read("src/app/layout.tsx");
    const commandCenter = read("src/components/command-center.tsx");

    expect(layout).toContain("Command Center");
    expect(commandCenter).toContain("Company Health Score");
    expect(commandCenter).toContain("Recommended next actions");
    expect(commandCenter).toContain('title="Memory"');
    expect(commandCenter).toContain('href="/memory"');
    expect(commandCenter).toContain('title="Intelligence"');
    expect(commandCenter).toContain('href="/intelligence"');
    expect(commandCenter).toContain('title="Actions"');
    expect(commandCenter).toContain('href="/actions"');
    expect(commandCenter).toContain('title="Workflows"');
    expect(commandCenter).toContain('href="/workflows"');
    expect(commandCenter).toContain("Explore company context");
    expect(commandCenter).toContain("See relationships between work, decisions, people, and code.");
    expect(commandCenter).toContain("Review audit trail and system activity.");
    expect(commandCenter).toContain("No real actions yet");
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
    expect(sources).toContain("Sync issues and pull requests");
    expect(sources).toContain("Review sync quality");
    expect(sources).toContain("Ask about this repo");
    expect(sources).toContain("Security details");
    expect(sources).toContain("Use owner/repo format, for example SaiKiran745/signalnerve.");
    expect(sources).toContain("Slack read-only setup");
    expect(sources).toContain("Sync Slack messages");
    expect(sources).toContain("Ask about Slack");
    expect(sources).toContain("What blockers came up this week?");
    expect(read("src/components/ask-company-memory.tsx")).toContain("What changed this week?");
    expect(read("src/components/ask-company-memory.tsx")).toContain("Current repo");
    expect(read("src/components/ask-company-memory.tsx")).toContain("Real GitHub");
    expect(read("src/components/ask-company-memory.tsx")).toContain("All real sources");
    expect(read("src/components/ask-company-memory.tsx")).toContain("Real Slack");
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
    expect(qa).toContain("Real Slack artifacts");
    expect(qa).toContain("Slack readiness");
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

    expect(proof).toContain("YC and design partner recording checklist");
    expect(proof).toContain("Recording readiness");
    expect(proof).toContain("Founder demo checklist");
    expect(proof).toContain("2-minute recording path");
    expect(proof).toContain("Safety checks");
    expect(proof).toContain("Before recording");
    expect(proof).toContain("Founder demo bullets");
    expect(proof).toContain("Ask verification");
    expect(proof).toContain("Real GitHub proof");
    expect(proof).toContain("Trust posture");
    expect(proof).toContain("Connected repo");
    expect(proof).toContain("Last synced");
    expect(proof).toContain("Latest repo question citations");
    expect(proof).not.toContain("Postgres");
    expect(proof).not.toContain("Prisma");
    expect(proof).not.toContain("DATABASE_URL");
    expect(proof).not.toContain("pgvector");
  });

  it("keeps trust page concise and avoids compliance overclaiming", () => {
    const trust = read("src/app/trust/page.tsx");

    expect(trust).toContain("Source access is controlled by you");
    expect(trust).toContain("Encrypted integration tokens");
    expect(trust).toContain("GitHub or Slack");
    expect(trust).toContain("Evidence-backed answers");
    expect(trust).toContain("Human approval");
    expect(trust).toContain("Audit trail");
    expect(trust).toContain("Data deletion");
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
    expect(env).toContain("INTEGRATION_SECRET_KEY");
    expect(env).toContain("ALLOW_REAL_SLACK_INGESTION");
    expect(env).toContain("SLACK_BOT_TOKEN");
    expect(env).toContain("NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL");
    expect(env).toContain("NEXT_PUBLIC_DEFAULT_WORKSPACE_ID");
    expect(env).toContain("NEXT_PUBLIC_DEFAULT_ROLE");
  });

  it("keeps authenticated primary navigation focused", () => {
    const layout = read("src/app/layout.tsx");
    const premiumUi = read("src/components/premium-ui.tsx");
    const primaryBlock = layout.slice(
      layout.indexOf("const primaryNavigation"),
      layout.indexOf("const secondaryNavigation"),
    );

    expect(primaryBlock).toContain("Command Center");
    expect(primaryBlock).toContain("Settings");
    for (const route of ["Login", "Memory", "Graph", "Activity", "Trust", "Demo", "Proof", "QA"]) {
      expect(primaryBlock).not.toContain(route);
    }
    const secondaryBlock = layout.slice(
      layout.indexOf("const secondaryNavigation"),
      layout.indexOf("export default function RootLayout"),
    );
    for (const route of ["Memory", "Graph", "Activity", "Trust", "QA", "Proof"]) {
      expect(secondaryBlock).toContain(`label: "${route}"`);
    }
    expect(secondaryBlock).not.toContain('label: "Demo"');
    expect(premiumUi).toContain('aria-label="Explore"');
    expect(premiumUi).toContain("Founder tools");
  });

  it("keeps demo navigation behind feature flags", () => {
    const layout = read("src/app/layout.tsx");
    const developerBlock = layout.slice(
      layout.indexOf("const developerNavigation"),
      layout.indexOf("return ("),
    );

    expect(developerBlock).toContain("flags.demoMode || flags.developerStatus");
    expect(developerBlock).toContain('label: "Demo"');
    expect(developerBlock).not.toContain('label: "Login"');
  });

  it("hides demo adapter actions from production command center recommendations", () => {
    const commandCenter = read("src/components/command-center.tsx");

    expect(commandCenter).toContain("hideDemoDataFromAsk");
    expect(commandCenter).toContain("target.endsWith");
    expect(commandCenter).toContain("No real actions yet");
    expect(commandCenter).not.toContain("[linear-demo]");
  });

  it("keeps proof checklist aligned to the recording walkthrough", () => {
    const proof = read("src/app/proof/page.tsx");

    expect(proof).toContain("Landing page");
    expect(proof).toContain("Login");
    expect(proof).toContain("Sources: GitHub connected");
    expect(proof).toContain("Sources: repo overview synced");
    expect(proof).toContain("QA: repo understanding ready");
    expect(proof).toContain('Ask: "What does this repo contain?"');
    expect(proof).toContain('Ask: "What should engineering focus on?"');
    expect(proof).toContain('Ask: "Which issues are stale?"');
    expect(proof).toContain("OpenAI synthesis ready");
    expect(proof).toContain("Demo data hidden from Ask");
    expect(proof).toContain("Developer status hidden");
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

  it("keeps secondary product pages available", () => {
    const pages = [
      ["src/app/memory/page.tsx", "Browse captured company knowledge."],
      [
        "src/app/graph/page.tsx",
        "Explore relationships between people, work, decisions, and code.",
      ],
      ["src/app/activity/page.tsx", "Activity"],
      ["src/app/trust/page.tsx", "Understand how SignalNerve protects data."],
      ["src/app/qa/page.tsx", "Real Workspace QA"],
      ["src/app/proof/page.tsx", "YC and design partner recording checklist"],
    ] as const;

    for (const [file, marker] of pages) {
      expect(read(file)).toContain(marker);
    }
  });
});
