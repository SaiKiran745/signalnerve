"use client";

import type { ReactNode } from "react";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { AppShell, SidebarNav, TopBar } from "@/components/premium-ui";

type NavItem = { href: Route; label: string };

export function AppFrame({
  children,
  primary,
  secondary,
  developer,
  publicLanding,
}: {
  children: ReactNode;
  primary: NavItem[];
  secondary: NavItem[];
  developer: NavItem[];
  publicLanding: boolean;
}) {
  const pathname = usePathname();
  const isPublicLanding = pathname === "/" && publicLanding;
  const isLogin = pathname === "/login";

  if (isPublicLanding || isLogin) {
    return <main className="public-shell">{children}</main>;
  }

  return (
    <AppShell>
      <SidebarNav primary={primary} secondary={secondary} developer={developer} />
      <main className="main">
        <TopBar />
        <div className="content-frame">{children}</div>
      </main>
    </AppShell>
  );
}
