import { PlaceholderPage } from "@/components/placeholder-page";

export default function AgentsPage() {
  return (
    <PlaceholderPage
      eyebrow="Agents"
      title="Permissioned AI agents"
      description="Agents will propose and execute workflows only through explicit permissions, approval gates, and audit logs."
      rows={[
        ["Agent execution", "Queue contract ready"],
        ["Human approvals", "Planned"],
        ["Action audit logs", "Required"],
      ]}
    />
  );
}
