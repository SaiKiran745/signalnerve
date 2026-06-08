import crypto from "node:crypto";
import type { AuthenticatedUser, PermissionScope } from "@/types/company-brain";

export const DEFAULT_DEV_PASSWORD = "company-brain-dev";

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Authentication is required.");
    this.name = "AuthenticationRequiredError";
  }
}

export class AuthorizationError extends Error {
  constructor() {
    super("Forbidden");
    this.name = "AuthorizationError";
  }
}

const roleScopes: Record<AuthenticatedUser["role"], PermissionScope[]> = {
  OWNER: [
    "memory:read",
    "sources:read",
    "sources:write",
    "reports:read",
    "graph:read",
    "actions:propose",
    "actions:edit",
    "actions:approve",
    "actions:execute",
    "actions:read",
    "agents:read",
    "agents:execute",
  ],
  ADMIN: [
    "memory:read",
    "sources:read",
    "sources:write",
    "reports:read",
    "graph:read",
    "actions:propose",
    "actions:edit",
    "actions:approve",
    "actions:execute",
    "actions:read",
    "agents:read",
  ],
  MEMBER: [
    "memory:read",
    "sources:read",
    "sources:write",
    "reports:read",
    "graph:read",
    "actions:propose",
    "actions:edit",
    "actions:approve",
    "actions:execute",
    "actions:read",
    "agents:read",
  ],
  VIEWER: ["memory:read", "sources:read", "reports:read", "graph:read", "actions:read"],
};

export function scopesForRole(role: AuthenticatedUser["role"]): PermissionScope[] {
  return roleScopes[role];
}

export function getPlaceholderSession(): AuthenticatedUser {
  const role = parseRole(process.env.AUTH_PLACEHOLDER_ROLE) ?? "OWNER";

  return {
    id: process.env.AUTH_PLACEHOLDER_USER_ID ?? "local-user",
    organizationId: process.env.AUTH_PLACEHOLDER_ORG_ID ?? "local-org",
    email: process.env.AUTH_PLACEHOLDER_EMAIL ?? "founder@example.com",
    name: process.env.AUTH_PLACEHOLDER_NAME ?? "Local Founder",
    role,
    scopes: roleScopes[role],
    authProvider: "demo",
    isDemoUser: true,
  };
}

export function getRequestSession(request: Request): AuthenticatedUser {
  const headers = request.headers;
  const headerUserId = headers.get("x-company-brain-user-id");
  const headerOrganizationId = headers.get("x-company-brain-org-id");
  const headerEmail = headers.get("x-company-brain-email");
  const headerName = headers.get("x-company-brain-name") ?? undefined;
  const headerRole = parseRole(headers.get("x-company-brain-role"));

  if (headerUserId && headerOrganizationId && headerEmail) {
    const role = headerRole ?? "MEMBER";
    return {
      id: headerUserId,
      organizationId: headerOrganizationId,
      email: headerEmail,
      name: headerName,
      role,
      scopes: roleScopes[role],
      authProvider: "trusted-header",
      isDemoUser: false,
    };
  }

  const cookieUser = sessionFromCookie(headers.get("cookie"));

  if (cookieUser) {
    return cookieUser;
  }

  if (process.env.AUTH_MODE === "required") {
    throw new AuthenticationRequiredError();
  }

  return getPlaceholderSession();
}

export function getAuthPasswordReadiness(env: NodeJS.ProcessEnv = process.env) {
  const password = env.AUTH_PASSWORD;
  const isProduction = env.NODE_ENV === "production";
  const isMissing = !password;
  const isDefault = !password || password === DEFAULT_DEV_PASSWORD;
  const ready = !isProduction || (!isMissing && !isDefault);
  const warnings = [
    isProduction && isMissing ? "AUTH_PASSWORD must be explicitly set in production." : "",
    isProduction && password === DEFAULT_DEV_PASSWORD
      ? "AUTH_PASSWORD is still using the local development default."
      : "",
  ].filter(Boolean);

  return {
    ready,
    isProduction,
    isMissing,
    isDefault,
    warnings,
    mode: isProduction ? "production" : "development",
  };
}

export function createPasswordSession(params: {
  email: string;
  password: string;
  organizationId: string;
  organizationName?: string;
  role: string;
  name?: string;
}): AuthenticatedUser {
  const readiness = getAuthPasswordReadiness();

  if (!readiness.ready) {
    throw new Error("Production authentication is not configured.");
  }

  const expectedPassword = process.env.AUTH_PASSWORD ?? DEFAULT_DEV_PASSWORD;

  if (params.password !== expectedPassword) {
    throw new Error("Invalid email or password.");
  }

  const role = parseRole(params.role) ?? "MEMBER";
  const userId = stableUserId(params.organizationId, params.email);

  return {
    id: userId,
    organizationId: params.organizationId,
    email: params.email,
    name: params.name ?? params.email.split("@")[0],
    role,
    scopes: roleScopes[role],
    authProvider: "environment",
    isDemoUser: false,
  };
}

export function createSessionCookie(user: AuthenticatedUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      organizationId: user.organizationId,
      email: user.email,
      name: user.name,
      role: user.role,
      authProvider: user.authProvider,
      isDemoUser: user.isDemoUser,
    }),
  ).toString("base64url");
  const signature = sign(payload);
  return `company_brain_session=${payload}.${signature}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`;
}

export function clearSessionCookie(): string {
  return "company_brain_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
}

export function can(user: AuthenticatedUser, scope: PermissionScope): boolean {
  return user.scopes.includes(scope);
}

export function requireScope(user: AuthenticatedUser, scope: PermissionScope): void {
  if (!can(user, scope)) {
    throw new AuthorizationError();
  }
}

function parseRole(value: string | null | undefined): AuthenticatedUser["role"] | undefined {
  const normalized = value?.toUpperCase();

  if (normalized === "OPERATOR") {
    return "MEMBER";
  }

  if (
    normalized === "OWNER" ||
    normalized === "ADMIN" ||
    normalized === "MEMBER" ||
    normalized === "VIEWER"
  ) {
    return normalized;
  }

  return undefined;
}

function sessionFromCookie(cookieHeader: string | null): AuthenticatedUser | undefined {
  const token = cookieHeader
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("company_brain_session="))
    ?.slice("company_brain_session=".length);

  if (!token) {
    return undefined;
  }

  const [payload, signature] = token.split(".");

  if (!payload || !signature || sign(payload) !== signature) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      id: string;
      organizationId: string;
      email: string;
      name?: string;
      role: string;
      authProvider?: AuthenticatedUser["authProvider"];
      isDemoUser?: boolean;
    };
    const role = parseRole(parsed.role) ?? "MEMBER";
    return {
      id: parsed.id,
      organizationId: parsed.organizationId,
      email: parsed.email,
      name: parsed.name,
      role,
      scopes: roleScopes[role],
      authProvider: parsed.authProvider ?? "environment",
      isDemoUser: parsed.isDemoUser ?? false,
    };
  } catch {
    return undefined;
  }
}

function sign(payload: string): string {
  return crypto
    .createHmac("sha256", process.env.AUTH_SESSION_SECRET ?? "company-brain-local-secret")
    .update(payload)
    .digest("base64url");
}

function stableUserId(organizationId: string, email: string): string {
  const digest = crypto
    .createHash("sha1")
    .update(`${organizationId}:${email.toLowerCase()}`)
    .digest("hex")
    .slice(0, 16);
  return `user_${digest}`;
}
