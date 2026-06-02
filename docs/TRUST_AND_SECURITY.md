# SignalNerve Trust and Security

SignalNerve is currently ready for controlled design-partner use with one scoped GitHub repository. It is not yet ready for broad production deployment.

## What SignalNerve ingests

- GitHub issues, pull requests, optional comments, labels, authors, assignees, state, timestamps, URLs, repository metadata, and linked references when a repo is connected.
- Demo Slack, GitHub, Linear/Jira, Notion, and meeting transcript artifacts when demo mode is run.
- Generated memory chunks, embeddings, graph nodes, graph edges, reports, alerts, risks, proposed actions, workflow runs, and audit logs.

## What is not ingested by default

- No broad organization-wide GitHub discovery.
- No Slack, Linear/Jira, Notion, support, CRM, email, or meeting real integrations yet.
- No customer data unless it appears in an explicitly connected source or seeded demo artifact.

## Read-only-first integration policy

The real GitHub path is read-only in this phase. It ingests issues, pull requests, and optional comments. It does not write to GitHub.

Use a fine-grained personal access token scoped to one repository with read-only permissions for Issues and Pull Requests. Avoid broad classic tokens.

## Organization scoping

All persisted product data is organization-scoped:

- source connections
- artifacts, chunks, embeddings
- queries and query results
- graph nodes, edges, and evidence
- reports, alerts, risks, feedback
- proposed actions, approvals, executions
- workflows and workflow evidence
- audit logs

Tests cover memory-level cross-organization isolation. More end-to-end multi-tenant integration tests should be added before broad production use.

## Evidence and citations

Every answer, report, alert, risk, graph node, graph edge, and proposed action should carry source evidence where available. Unsupported claims should return insufficient evidence.

## Human approval before actions

Actions are previewable and approval-gated. Meaningful actions do not execute without a human approval step. Phase 8A uses mock/demo action adapters.

## Audit logs

Audit logs record ingestion, query, graph extraction, report generation, alert and risk generation, feedback, action lifecycle events, workflow runs, source connect/sync/disconnect, and demo orchestration.

## Data deletion controls

Disconnecting GitHub deletes imported GitHub artifacts for the current organization and records an audit event. Full retention policies and scheduled deletion are future work.

## Token and encryption limitations

GitHub tokens are stored in plaintext in this local readiness build. Source data encryption beyond database/provider defaults is not implemented yet.

Before production:

- add encrypted secret storage
- add GitHub OAuth or a secure token vault
- add retention policy controls
- add tenant administration and audit export
- add production auth provider and SSO-ready seams

## Model training policy

SignalNerve does not use customer or workspace data for model training unless explicitly allowed by the organization in a future contractual policy.

## SOC 2 direction

SignalNerve is being built in a SOC 2-ready direction: auditability, least-privilege source access, approvals, evidence traceability, and tenant scoping. It does not claim SOC 2 compliance today.
