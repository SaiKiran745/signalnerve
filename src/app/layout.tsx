import type { Metadata } from "next";
import type { Route } from "next";
import { AppFrame } from "@/components/app-frame";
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
  { href: "/settings", label: "Settings" },
] satisfies Array<{ href: Route; label: string }>;

const secondaryNavigation = [
  { href: "/memory", label: "Memory" },
  { href: "/graph", label: "Graph" },
  { href: "/activity", label: "Activity" },
  { href: "/trust", label: "Trust" },
] satisfies Array<{ href: Route; label: string }>;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const flags = getFeatureFlags();
  const developerNavigation = [
    ...(flags.demoMode || flags.developerStatus
      ? [
          { href: "/demo" as Route, label: "Demo" },
          { href: "/proof" as Route, label: "Proof" },
          { href: "/qa" as Route, label: "QA" },
        ]
      : []),
    ...(flags.developerStatus
      ? [
          { href: "/pitch" as Route, label: "Pitch" },
          { href: "/api/health" as Route, label: "Health" },
        ]
      : []),
  ];

  return (
    <html lang="en">
      <body>
        <AppFrame
          primary={primaryNavigation}
          secondary={secondaryNavigation}
          developer={developerNavigation}
          publicLanding={flags.publicLanding}
        >
          {children}
        </AppFrame>
      </body>
    </html>
  );
}
