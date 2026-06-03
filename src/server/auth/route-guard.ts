import { NextResponse } from "next/server";
import type { AuthenticatedUser } from "@/types/company-brain";
import { AuthenticationRequiredError, AuthorizationError, getRequestSession } from "./session";

export function authErrorResponse(error: unknown): NextResponse | undefined {
  if (error instanceof AuthenticationRequiredError) {
    return NextResponse.json({ ok: false, error: "Authentication required" }, { status: 401 });
  }

  if (error instanceof AuthorizationError) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  return undefined;
}

export async function withApiSession(
  request: Request,
  handler: (user: AuthenticatedUser) => Promise<NextResponse> | NextResponse,
): Promise<NextResponse> {
  try {
    const user = getRequestSession(request);
    return await handler(user);
  } catch (error) {
    const response = authErrorResponse(error);
    if (response) return response;

    throw error;
  }
}

export const withRouteSession = withApiSession;
