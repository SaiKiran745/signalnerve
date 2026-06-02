import type { ArtifactKind, SourceArtifact, SourceType } from "@/types/company-brain";
import type { IntegrationAdapter, IntegrationConnection, RawSourceArtifact } from "./adapter";

export type DemoArtifactInput = {
  externalId: string;
  title: string;
  body: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  url: string;
  kind: ArtifactKind;
  metadata: Record<string, unknown>;
};

export class DemoIntegrationAdapter implements IntegrationAdapter {
  constructor(
    readonly sourceType: SourceType,
    private readonly artifacts: DemoArtifactInput[],
  ) {}

  async connect(connection: IntegrationConnection): Promise<IntegrationConnection> {
    return connection;
  }

  async fetchArtifacts(_connection: IntegrationConnection): Promise<RawSourceArtifact[]> {
    return this.artifacts;
  }

  async normalizeArtifact(
    rawArtifact: RawSourceArtifact,
    connection: IntegrationConnection,
  ): Promise<SourceArtifact> {
    const artifact = rawArtifact as DemoArtifactInput;

    return {
      id: `${connection.organizationId}_${this.sourceType.toLowerCase()}_${artifact.externalId}`,
      organizationId: connection.organizationId,
      sourceConnectionId: connection.id,
      sourceType: this.sourceType,
      externalId: artifact.externalId,
      title: artifact.title,
      body: artifact.body,
      author: artifact.author,
      createdAt: artifact.createdAt,
      updatedAt: artifact.updatedAt,
      url: artifact.url,
      kind: artifact.kind,
      metadata: artifact.metadata,
      permissions: {
        visibility: "organization",
        allowedRoles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"],
        allowedUserIds: [],
      },
      ingestionStatus: "pending",
      confidence: "medium",
    };
  }

  async sync(connection: IntegrationConnection) {
    const connected = await this.connect(connection);
    const rawArtifacts = await this.fetchArtifacts(connected);
    const artifacts = await Promise.all(
      rawArtifacts.map((artifact) => this.normalizeArtifact(artifact, connected)),
    );

    return {
      connectionId: connection.id,
      artifacts,
      fetchedAt: new Date().toISOString(),
    };
  }

  async disconnect(_connection: IntegrationConnection): Promise<void> {
    return;
  }
}
