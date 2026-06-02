# Company Brain Demo Script

## 2-minute demo

1. Open `/demo` and click **Run Company Brain Demo**.
2. Explain that the system ingests Slack, GitHub, Linear/Jira, Notion, and meeting transcript artifacts.
3. Show the command center summary: active alerts, highest risks, pending approvals, latest report, and audit activity.
4. Open one alert and point to source evidence.
5. Open one proposed action, show the preview, approve it, and execute the mock action.
6. Open `/activity` and show that ingestion, graph extraction, alerting, workflow, approval, and execution were audited.

## 5-minute demo

1. Start at `/pitch` for the problem and loop.
2. Run `/demo`.
3. Open `/memory` and inspect a source artifact plus chunks.
4. Open `/graph` and show the customer -> request -> decision -> task/issue -> code change chain.
5. Open `/reports` and show report sections with evidence.
6. Open `/actions` and complete the approval-gated mock execution.
7. Open `/workflows` and run a weekly leadership review.
8. Ask `/ask`: “What should I focus on today?”
9. Close on `/activity` and `/settings` to show auditability, runtime status, demo labels, and permission posture.

## YC interview talking points

- Company work is scattered across tools, so leaders miss promises, repeated customer issues, and disconnected work.
- Search alone is not enough; the product creates an operating graph and closes the loop with permissioned actions.
- Every claim and action is tied to evidence.
- The current product is Postgres-backed and demo-safe, with a real-ready GitHub adapter path.
- Near-term wedge: AI-native teams that already run on Slack, GitHub, Linear, Notion, and customer conversations.

## Technical architecture summary

- Next.js App Router with TypeScript.
- Postgres through Prisma.
- Source adapters for demo integrations and real-ready GitHub token sync.
- Memory ingestion with chunks and embeddings.
- Hybrid retrieval using vector similarity, keyword overlap, recency, source type, graph relevance, and confidence.
- Operational graph, intelligence alerts, risk scores, reports, permissioned actions, workflows, role views, agent workspace, and audit center.
- Request-aware auth foundation with trusted-header identity and demo fallback.

## Current limitations

- Clerk/Auth.js is not wired yet; trusted-header auth is the real-ready provider seam for deployment behind an auth proxy.
- Only GitHub has a real token-based ingestion adapter path.
- Slack, Linear/Jira, Notion, meetings, support, and email remain demo/mock adapters.
- pgvector is configured; production ranking should add database-side vector search and evaluation datasets.
- Data retention and enterprise approval policies are placeholders.
