import type { SourceType } from "@/types/company-brain";
import type { IntegrationAdapter } from "./adapter";
import { DemoIntegrationAdapter } from "./demo-adapter-base";
import { demoArtifactsBySource } from "./demo-data";
import { GitHubIntegrationAdapter } from "./github-adapter";
import { SlackIntegrationAdapter } from "./slack-adapter";

const adapters: Record<SourceType, IntegrationAdapter> = {
  SLACK: process.env.SLACK_BOT_TOKEN
    ? new SlackIntegrationAdapter()
    : new DemoIntegrationAdapter("SLACK", demoArtifactsBySource.SLACK),
  GITHUB:
    process.env.GITHUB_SYNC_TOKEN && process.env.GITHUB_SYNC_REPOSITORIES
      ? new GitHubIntegrationAdapter()
      : new DemoIntegrationAdapter("GITHUB", demoArtifactsBySource.GITHUB),
  LINEAR: new DemoIntegrationAdapter("LINEAR", demoArtifactsBySource.LINEAR),
  JIRA: new DemoIntegrationAdapter("JIRA", demoArtifactsBySource.JIRA),
  NOTION: new DemoIntegrationAdapter("NOTION", demoArtifactsBySource.NOTION),
  MEETING_TRANSCRIPT: new DemoIntegrationAdapter(
    "MEETING_TRANSCRIPT",
    demoArtifactsBySource.MEETING_TRANSCRIPT,
  ),
};

export function getIntegrationAdapter(sourceType: SourceType): IntegrationAdapter {
  const adapter = adapters[sourceType];

  if (!adapter) {
    throw new Error(`No integration adapter registered for source type ${sourceType}`);
  }

  return adapter;
}

export function listRegisteredAdapters(): SourceType[] {
  return Object.keys(adapters) as SourceType[];
}
