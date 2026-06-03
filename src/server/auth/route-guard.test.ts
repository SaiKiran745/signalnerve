import { describe, expect, it } from "vitest";
import { AuthorizationError } from "./session";
import { withApiSession } from "./route-guard";

describe("API route auth guard", () => {
  it("returns 403 JSON for permission failures", async () => {
    const response = await withApiSession(
      new Request("http://localhost/api/test", {
        headers: {
          "x-company-brain-user-id": "viewer",
          "x-company-brain-org-id": "org-test",
          "x-company-brain-email": "viewer@example.com",
          "x-company-brain-role": "VIEWER",
        },
      }),
      async () => {
        throw new AuthorizationError();
      },
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ ok: false, error: "Forbidden" });
  });
});
