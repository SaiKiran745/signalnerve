import type { Metadata } from "next";
import type { Route } from "next";
import { AppShell, SidebarNav, TopBar } from "@/components/premium-ui";
import { getFeatureFlags } from "@/server/runtime/feature-flags";
import "./globals.css";

export const metadata: Metadata = {
  title: "SignalNerve",
  description: "Operating intelligence for AI-native teams.",
};

const primaryNavigation = [
  { href: "/command-center", label: "Command Center" },
  { href: "/ask", label: "Ask" },
  { href: "/sources", label: "Sources" },
  { href: "/intelligence", label: "Intelligence" },
  { href: "/actions", label: "Actions" },
  { href: "/workflows", label: "Workflows" },
] satisfies Array<{ href: Route; label: string }>;

const secondaryNavigation = [
  { href: "/memory", label: "Memory" },
  { href: "/graph", label: "Graph" },
  { href: "/activity", label: "Activity" },
  { href: "/trust", label: "Trust" },
  { href: "/settings", label: "Settings" },
] satisfies Array<{ href: Route; label: string }>;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const flags = getFeatureFlags();
  const developerNavigation = [
    ...(flags.demoMode
      ? [
          { href: "/demo" as Route, label: "Demo" },
          { href: "/proof" as Route, label: "Proof" },
          { href: "/qa" as Route, label: "QA" },
        ]
      : []),
    ...(flags.developerStatus
      ? [
          { href: "/pitch" as Route, label: "Pitch" },
          { href: "/login" as Route, label: "Login" },
          { href: "/api/health" as Route, label: "Health" },
        ]
      : [{ href: "/login" as Route, label: "Login" }]),
  ];

  return (
    <html lang="en">
      <body>
        <AppShell>
          <SidebarNav
            primary={primaryNavigation}
            secondary={secondaryNavigation}
            developer={developerNavigation}
          />
          <main className="main">
            <TopBar />
            {children}
          </main>
        </AppShell>
      </body>
    </html>
  );
}
