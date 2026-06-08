import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/prisma";

const ENCRYPTED_PREFIX = "enc:v1:";

export function integrationSecretKeyConfigured() {
  return Boolean(process.env.INTEGRATION_SECRET_KEY);
}

export function integrationSecretProductionReady() {
  return process.env.NODE_ENV !== "production" || integrationSecretKeyConfigured();
}

export function integrationSecretWarnings() {
  if (integrationSecretKeyConfigured()) {
    return [];
  }

  return [
    "INTEGRATION_SECRET_KEY is missing. Real integration tokens cannot be stored safely in production.",
  ];
}

export function encryptIntegrationSecret(secret: string): string {
  const key = encryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    ENCRYPTED_PREFIX,
    iv.toString("base64url"),
    ".",
    tag.toString("base64url"),
    ".",
    ciphertext.toString("base64url"),
  ].join("");
}

export function decryptIntegrationSecret(value: string): string {
  if (!isEncryptedSecret(value)) {
    return value;
  }

  const key = encryptionKey();
  const [ivText, tagText, ciphertextText] = value.slice(ENCRYPTED_PREFIX.length).split(".");

  if (!ivText || !tagText || !ciphertextText) {
    throw new Error("Invalid encrypted integration secret.");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function isEncryptedSecret(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(ENCRYPTED_PREFIX);
}

export function tokenConfigured(config: Record<string, unknown>) {
  return Boolean(config.hasToken || config.encryptedToken || config.token);
}

export function redactIntegrationConfig(config: Record<string, unknown>): Record<string, unknown> {
  const hasToken = tokenConfigured(config);
  const { token: _token, encryptedToken: _encryptedToken, ...safeConfig } = config;

  return {
    ...safeConfig,
    token: hasToken ? "[redacted]" : undefined,
    hasToken,
    tokenConfigured: hasToken,
    tokenStorage:
      typeof config.encryptedToken === "string"
        ? "encrypted"
        : hasToken
          ? "legacy_plaintext"
          : "none",
  };
}

export async function readServerIntegrationToken(params: {
  connectionId: string;
  organizationId: string;
  provider: string;
  config: Record<string, unknown>;
  tokenEnvFallback?: string;
}): Promise<string | undefined> {
  const encryptedToken =
    typeof params.config.encryptedToken === "string" ? params.config.encryptedToken : undefined;

  if (encryptedToken) {
    return decryptIntegrationSecret(encryptedToken);
  }

  const legacyToken = typeof params.config.token === "string" ? params.config.token : undefined;

  if (legacyToken && legacyToken !== "[redacted]") {
    await migrateLegacyPlaintextToken({
      connectionId: params.connectionId,
      organizationId: params.organizationId,
      provider: params.provider,
      config: params.config,
      token: legacyToken,
    });
    return legacyToken;
  }

  return params.tokenEnvFallback;
}

export async function migrateLegacyPlaintextToken(params: {
  connectionId: string;
  organizationId: string;
  provider: string;
  config: Record<string, unknown>;
  token: string;
}) {
  if (!integrationSecretKeyConfigured() || process.env.MEMORY_REPOSITORY === "file") {
    return;
  }

  const { token: _token, ...configWithoutToken } = params.config;

  await prisma.sourceConnection.updateMany({
    where: {
      id: params.connectionId,
      organizationId: params.organizationId,
      provider: params.provider as Prisma.EnumSourceProviderFilter<"SourceConnection">,
    },
    data: {
      config: {
        ...configWithoutToken,
        encryptedToken: encryptIntegrationSecret(params.token),
        hasToken: true,
        tokenConfigured: true,
        tokenStorage: "encrypted",
        legacyPlaintextMigratedAt: new Date().toISOString(),
      } as Prisma.InputJsonObject,
    },
  });
}

export function encryptedTokenConfig(token: string): Record<string, unknown> {
  if (integrationSecretKeyConfigured()) {
    return {
      encryptedToken: encryptIntegrationSecret(token),
      hasToken: true,
      tokenConfigured: true,
      tokenStorage: "encrypted",
    };
  }

  return {
    token,
    hasToken: true,
    tokenConfigured: true,
    tokenStorage: "legacy_plaintext",
    tokenStorageWarning: "INTEGRATION_SECRET_KEY is missing. Token storage is not production-safe.",
  };
}

function encryptionKey() {
  const raw = process.env.INTEGRATION_SECRET_KEY;

  if (!raw) {
    throw new Error("INTEGRATION_SECRET_KEY is required to encrypt integration secrets.");
  }

  if (raw.startsWith("base64:")) {
    const decoded = Buffer.from(raw.slice("base64:".length), "base64");
    if (decoded.length === 32) {
      return decoded;
    }
  }

  return crypto.createHash("sha256").update(raw).digest();
}
