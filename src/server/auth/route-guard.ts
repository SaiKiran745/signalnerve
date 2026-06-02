import { NextResponse } from "next/server";
import { AuthenticationRequiredError, getRequestSession } from "./session";

export function withRouteSession<T>(
  request: Request,
  handler: (user: ReturnType<typeof getRequestSession>) => Promise<T>,
): Promise<T | NextResponse> {
  try {
    return handler(getRequestSession(request));
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      return Promise.resolve(
        NextResponse.json(
          { error: "Authentication required", authMode: process.env.AUTH_MODE ?? "demo" },
          { status: 401 },
        ),
      );
    }

    throw error;
  }
}
