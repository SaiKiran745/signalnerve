import type { IntegrationSyncResult, SourceArtifact, SourceType } from "@/types/company-brain";

export type IntegrationConnection = {
  id: string;
  organizationId: string;
  sourceType: SourceType;
  displayName: string;
  cursor?: string;
  config: Record<string, unknown>;
};

export type RawSourceArtifact = Record<string, unknown>;

export interface IntegrationAdapter {
  sourceType: SourceType;
  connect(connection: IntegrationConnection): Promise<IntegrationConnection>;
  fetchArtifacts(connection: IntegrationConnection): Promise<RawSourceArtifact[]>;
  normalizeArtifact(
    rawArtifact: RawSourceArtifact,
    connection: IntegrationConnection,
  ): Promise<SourceArtifact>;
  sync(connection: IntegrationConnection): Promise<IntegrationSyncResult>;
  disconnect(connection: IntegrationConnection): Promise<void>;
}
