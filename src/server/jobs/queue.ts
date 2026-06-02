import crypto from "node:crypto";
import type { JobName, JobPayload, QueuedJob } from "@/types/company-brain";

export interface JobQueue {
  enqueue(name: JobName, payload: JobPayload): Promise<QueuedJob>;
  list(): Promise<QueuedJob[]>;
}

export class InMemoryJobQueue implements JobQueue {
  private readonly jobs: QueuedJob[] = [];

  async enqueue(name: JobName, payload: JobPayload): Promise<QueuedJob> {
    const job: QueuedJob = {
      id: crypto.randomUUID(),
      name,
      payload,
      status: "queued",
      createdAt: new Date().toISOString(),
    };

    this.jobs.push(job);
    return job;
  }

  async list(): Promise<QueuedJob[]> {
    return [...this.jobs];
  }
}

export const jobQueue = new InMemoryJobQueue();
