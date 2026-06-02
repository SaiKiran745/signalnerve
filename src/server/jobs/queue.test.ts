import { describe, expect, it } from "vitest";
import { InMemoryJobQueue } from "./queue";

describe("in-memory job queue", () => {
  it("enqueues jobs through the background job abstraction", async () => {
    const queue = new InMemoryJobQueue();

    const job = await queue.enqueue("source.sync", {
      connectionId: "connection_1",
    });

    expect(job.status).toBe("queued");
    await expect(queue.list()).resolves.toEqual([job]);
  });
});
