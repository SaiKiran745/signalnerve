import { NextResponse } from "next/server";
import { getAuthPasswordReadiness } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { getFeatureFlags } from "@/server/runtime/feature-flags";
import { getStorageRuntime } from "@/server/runtime/storage-mode";
import {
  integrationSecretKeyConfigured,
  integrationSecretWarnings,
} from "@/server/security/integration-secrets";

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
  const realSlackIngestionEnabled = process.env.ALLOW_REAL_SLACK_INGESTION === "true";
  const storage = getStorageRuntime();
  const flags = getFeatureFlags();
  const authPassword = getAuthPasswordReadiness();
  const aiProvider = process.env.AI_PROVIDER ?? "mock";
  const aiReady = aiProvider === "openai" ? Boolean(process.env.OPENAI_API_KEY) : true;
  const warnings = [
    process.env.AUTH_MODE !== "required"
      ? "AUTH_MODE is not required; demo fallback may be active."
      : "",
    ...authPassword.warnings,
    realDataIngestionEnabled
      ? "Real GitHub ingestion is enabled. Use only read-only, single-repo tokens."
      : "",
    ...integrationSecretWarnings(),
    "Source data encryption is limited to database/provider defaults.",
    aiProvider === "openai" && !process.env.OPENAI_API_KEY
      ? "AI_PROVIDER is openai but OPENAI_API_KEY is missing; mock fallback will be used."
      : "",
  ].filter(Boolean);

  return NextResponse.json({
    ok: true,
    service: "signalnerve",
    appStatus: "ok",
    phase: "9A",
    database,
    storage,
    authMode: process.env.AUTH_MODE ?? "demo",
    authReady:
      process.env.AUTH_MODE === "required" &&
      Boolean(process.env.AUTH_SESSION_SECRET) &&
      authPassword.ready,
    ai: {
      provider: aiProvider,
      model: process.env.AI_MODEL || (aiProvider === "openai" ? "gpt-4o-mini" : "mock"),
      ready: aiReady,
      openAIKeyConfigured: Boolean(process.env.OPENAI_API_KEY),
      synthesisApi: aiProvider === "openai" ? "responses" : "mock",
    },
    integrationMode: {
      github: realDataIngestionEnabled || process.env.GITHUB_SYNC_TOKEN ? "real-ready" : "demo",
      slack: realSlackIngestionEnabled || process.env.SLACK_BOT_TOKEN ? "real-ready" : "disabled",
      linearJira: "coming-soon",
      notion: "coming-soon",
    },
    realDataIngestion: {
      enabled: realDataIngestionEnabled,
      slackEnabled: realSlackIngestionEnabled,
      githubTokenConfigured: Boolean(process.env.GITHUB_SYNC_TOKEN),
      slackTokenConfigured: Boolean(process.env.SLACK_BOT_TOKEN),
      integrationSecretKeyConfigured: integrationSecretKeyConfigured(),
      plaintextTokenStorageWarning: !integrationSecretKeyConfigured(),
    },
    requiredEnv,
    featureFlags: {
      demoMode: flags.demoMode,
      developerStatus: flags.developerStatus,
      mockActions: flags.mockActions,
      hideDemoDataFromAsk: flags.hideDemoDataFromAsk,
      publicLanding: flags.publicLanding,
    },
    deployment: {
      marketingDomain: process.env.MARKETING_DOMAIN ?? "signal-nerve.com",
      appDomain: process.env.APP_DOMAIN ?? "app.signal-nerve.com",
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    },
    readiness: {
      requiredEnvPresent: Object.values(requiredEnv).every(Boolean),
      databaseReady: database === "ok",
      authReady:
        process.env.AUTH_MODE === "required" &&
        Boolean(process.env.AUTH_SESSION_SECRET) &&
        authPassword.ready,
      appUrlConfigured: Boolean(process.env.NEXT_PUBLIC_APP_URL),
      realGitHubIngestionEnabled: realDataIngestionEnabled,
      realSlackIngestionEnabled: realSlackIngestionEnabled,
      aiReady,
      demoModeEnabled: flags.demoMode,
      developerStatusEnabled: flags.developerStatus,
      mockActionsEnabled: flags.mockActions,
      hideDemoDataFromAskEnabled: flags.hideDemoDataFromAsk,
      defaultDevPasswordNotUsed: !authPassword.isDefault,
      storageReady: storage.isProductionReady,
      designPartnerReady:
        database === "ok" &&
        storage.isProductionReady &&
        Boolean(process.env.AUTH_SESSION_SECRET) &&
        authPassword.ready,
      checklist: {
        hostedPostgresConnected: database === "ok",
        prismaMigrationsApplied: database === "ok",
        strongAuthPasswordSet: authPassword.ready && !authPassword.isDefault,
        authSessionSecretSet: Boolean(process.env.AUTH_SESSION_SECRET),
        appUrlConfigured: Boolean(process.env.NEXT_PUBLIC_APP_URL),
        realGitHubIngestionEnabled: realDataIngestionEnabled,
        realSlackIngestionEnabled: realSlackIngestionEnabled,
        integrationSecretKeyConfigured: integrationSecretKeyConfigured(),
        aiProviderConfigured: aiReady,
        defaultDevPasswordNotUsed: !authPassword.isDefault,
        demoDataHiddenFromAsk: flags.hideDemoDataFromAsk,
      },
    },
    warnings,
  });
}
