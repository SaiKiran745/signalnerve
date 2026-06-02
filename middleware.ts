import { NextResponse, type NextRequest } from "next/server";

const publicPrefixes = [
  "/_next",
  "/favicon.ico",
  "/login",
  "/demo",
  "/pitch",
  "/trust",
  "/api/health",
  "/api/auth/session",
];

export function middleware(request: NextRequest) {
  if (process.env.AUTH_MODE !== "required") {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  if (publicPrefixes.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const hasTrustedIdentity =
    request.headers.has("x-company-brain-user-id") &&
    request.headers.has("x-company-brain-org-id") &&
    request.headers.has("x-company-brain-email");

  const hasSessionCookie = request.cookies.has("company_brain_session");

  if (hasTrustedIdentity || hasSessionCookie) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/demo";
  url.searchParams.set("auth", "required");
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!.*\\..*).*)"],
};
