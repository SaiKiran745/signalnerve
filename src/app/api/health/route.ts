import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { getStorageRuntime } from "@/server/runtime/storage-mode";

export async function GET() {
  let database = "not_configured";

  if (process.env.DATABASE_URL) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = "ok";
    } catch {
      database = "error";
    }
  }

  const requiredEnv = {
    DATABASE_URL: Boolean(process.env.DATABASE_URL),
    AUTH_MODE: Boolean(process.env.AUTH_MODE),
    AUTH_SESSION_SECRET: Boolean(process.env.AUTH_SESSION_SECRET),
    NEXT_PUBLIC_APP_URL: Boolean(process.env.NEXT_PUBLIC_APP_URL),
  };
  const realDataIngestionEnabled = process.env.ALLOW_REAL_GITHUB_INGESTION === "true";
  const storage = getStorageRuntime();
  const warnings = [
    process.env.AUTH_MODE !== "required"
      ? "AUTH_MODE is not required; demo fallback may be active."
      : "",
    realDataIngestionEnabled
      ? "Real GitHub ingestion is enabled. Use only read-only, single-repo tokens."
      : "",
    "GitHub token storage is plaintext until encrypted secrets are implemented.",
    "Source data encryption is limited to database/provider defaults.",
  ].filter(Boolean);

  return NextResponse.json({
    ok: true,
    service: "signalnerve",
    appStatus: "ok",
    phase: "8A",
    database,
    storage,
    authMode: process.env.AUTH_MODE ?? "demo",
    integrationMode: {
      github: realDataIngestionEnabled || process.env.GITHUB_SYNC_TOKEN ? "real-ready" : "demo",
      slack: "coming-soon",
      linearJira: "coming-soon",
      notion: "coming-soon",
    },
    realDataIngestion: {
      enabled: realDataIngestionEnabled,
      githubTokenConfigured: Boolean(process.env.GITHUB_SYNC_TOKEN),
      plaintextTokenStorageWarning: true,
    },
    requiredEnv,
    deployment: {
      marketingDomain: process.env.MARKETING_DOMAIN ?? "signal-nerve.com",
      appDomain: process.env.APP_DOMAIN ?? "app.signal-nerve.com",
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    },
    readiness: {
      requiredEnvPresent: Object.values(requiredEnv).every(Boolean),
      databaseReady: database === "ok",
      storageReady: storage.isProductionReady,
      designPartnerReady:
        database === "ok" && storage.isProductionReady && Boolean(process.env.AUTH_SESSION_SECRET),
    },
    warnings,
  });
}
