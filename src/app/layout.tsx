import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { getStorageRuntime } from "@/server/runtime/storage-mode";
import "./globals.css";

export const metadata: Metadata = {
  title: "SignalNerve",
  description: "AI operating system foundation for AI-native companies.",
};

const navigation = [
  { href: "/", label: "Dashboard" },
  { href: "/demo", label: "Demo" },
  { href: "/proof", label: "Proof" },
  { href: "/qa", label: "QA" },
  { href: "/trust", label: "Trust" },
  { href: "/pitch", label: "Pitch" },
  { href: "/login", label: "Login" },
  { href: "/workflows", label: "Workflows" },
  { href: "/agent", label: "Agent" },
  { href: "/memory", label: "Memory" },
  { href: "/ask", label: "Ask" },
  { href: "/sources", label: "Sources" },
  { href: "/reports", label: "Reports" },
  { href: "/alerts", label: "Alerts" },
  { href: "/actions", label: "Actions" },
  { href: "/activity", label: "Activity" },
  { href: "/settings", label: "Settings" },
  { href: "/graph", label: "Graph" },
  { href: "/agents", label: "Agents" },
] satisfies Array<{ href: Route; label: string }>;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const storage = getStorageRuntime();

  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <aside className="sidebar">
            <div className="brand">
              <strong>SignalNerve</strong>
              <span>AI-native operating memory</span>
            </div>
            <nav className="nav" aria-label="Primary navigation">
              {navigation.map((item) => (
                <Link key={item.href} href={item.href}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </aside>
          <main className="main">
            <div className="topbar">
              <span className="eyebrow">Phase 8A trust and first real workspace proof</span>
              <span className="status-pill">{storage.label}</span>
            </div>
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
