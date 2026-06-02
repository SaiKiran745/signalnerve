import type { ActionType, PermissionScope, ProposedAction } from "@/types/company-brain";

export type ActionExecutionContext = {
  action: ProposedAction;
  actorUserId: string;
  organizationId: string;
};

export type ActionAdapterResult = {
  externalId: string;
  externalUrl: string;
  message: string;
  metadata: Record<string, unknown>;
};

export interface ActionAdapter {
  validate(input: Record<string, unknown>): Promise<void>;
  preview(input: Record<string, unknown>, context: ActionExecutionContext): Promise<string>;
  execute(
    input: Record<string, unknown>,
    context: ActionExecutionContext,
  ): Promise<ActionAdapterResult>;
  rollback(
    input: Record<string, unknown>,
    context: ActionExecutionContext,
  ): Promise<ActionAdapterResult>;
  requiredPermissions(actionType: ActionType): PermissionScope[];
  auditMetadata(input: Record<string, unknown>): Record<string, unknown>;
}

class DemoActionAdapter implements ActionAdapter {
  constructor(private readonly integration: string) {}

  async validate(input: Record<string, unknown>): Promise<void> {
    if (!input.title || !input.body) {
      throw new Error("Action payload requires title and body.");
    }
  }

  async preview(input: Record<string, unknown>, context: ActionExecutionContext): Promise<string> {
    await this.validate(input);
    return [
      `[${this.integration}] ${context.action.type}`,
      `Title: ${String(input.title)}`,
      `Body: ${String(input.body)}`,
      input.owner ? `Owner: ${String(input.owner)}` : "",
      input.channel ? `Channel: ${String(input.channel)}` : "",
      input.recipient ? `Recipient: ${String(input.recipient)}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  async execute(
    input: Record<string, unknown>,
    context: ActionExecutionContext,
  ): Promise<ActionAdapterResult> {
    await this.validate(input);

    if (input.simulateFailure === true) {
      throw new Error("Demo adapter simulated execution failure.");
    }

    const externalId = `demo-${this.integration}-${context.action.id.slice(0, 8)}`;

    return {
      externalId,
      externalUrl: `https://demo.company-brain.local/${this.integration}/${externalId}`,
      message: `Mock ${this.integration} action executed after approval.`,
      metadata: {
        actionType: context.action.type,
        payloadTitle: input.title,
        demoOnly: true,
      },
    };
  }

  async rollback(
    _input: Record<string, unknown>,
    context: ActionExecutionContext,
  ): Promise<ActionAdapterResult> {
    return {
      externalId: `rollback-${context.action.id.slice(0, 8)}`,
      externalUrl: "",
      message: "Demo rollback recorded. No third-party state was changed.",
      metadata: { demoOnly: true },
    };
  }

  requiredPermissions(actionType: ActionType): PermissionScope[] {
    if (actionType.startsWith("DRAFT_") || actionType === "GENERATE_WEEKLY_UPDATE") {
      return ["actions:read", "actions:propose", "actions:approve", "actions:execute"];
    }

    return ["actions:read", "actions:propose", "actions:approve", "actions:execute"];
  }

  auditMetadata(input: Record<string, unknown>): Record<string, unknown> {
    return {
      integration: this.integration,
      payloadKeys: Object.keys(input),
      demoOnly: true,
    };
  }
}

const adapters = new Map<string, ActionAdapter>(
  ["linear-demo", "jira-demo", "slack-demo", "email-demo", "notion-demo", "report-demo"].map(
    (integration) => [integration, new DemoActionAdapter(integration)],
  ),
);

export function getActionAdapter(targetIntegration: string): ActionAdapter {
  const adapter = adapters.get(targetIntegration);

  if (!adapter) {
    throw new Error(`No action adapter registered for ${targetIntegration}`);
  }

  return adapter;
}

export function listActionAdapters(): string[] {
  return [...adapters.keys()];
}
