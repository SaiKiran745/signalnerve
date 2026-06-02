# Company Brain Product Brief

## Vision

Company Brain is an AI Operating System for AI-native companies. It captures activity from tools such as Slack, GitHub, Linear/Jira, Notion/docs, meetings, tickets, customer interactions, and support systems. It turns that activity into company memory, an operational graph, cited answers, operating reports, alerts, permissioned actions, workflows, and a command center for running the company with evidence.

## Architecture Rules

1. Every AI answer must include citations to source artifacts.
2. Permissioning, audit logs, and traceability are first-class features.
3. Integrations must be explicit adapters. If a real provider is unavailable, use a mock or demo adapter behind the same interface.
4. Product code should depend on stable service interfaces, not directly on vendor SDKs.
5. Prefer simple modular systems over broad abstractions that are not yet earned.
6. Keep source artifacts and derived AI outputs separate.
7. Background work must go through a job abstraction, even while the implementation is in-memory.
8. Database changes should preserve a path toward Postgres, pgvector, operational graph entities, and auditability.
9. Tests should cover policies and boundaries where regressions would be costly.

## Phase Roadmap

### Phase 0: Repository Foundation

- Next.js TypeScript app.
- Prisma Postgres schema.
- Dashboard shell and placeholder product routes.
- Auth placeholder.
- AI provider, integration adapter, background job, audit, and shared type abstractions.
- Basic linting, formatting, and tests.

### Phase 1: Source-Connected Memory

- Generic integration adapter interface with connect, fetch, normalize, sync, and disconnect lifecycle.
- Demo adapters for Slack, GitHub, Linear/Jira, Notion, and meeting transcripts.
- Ingestion pipeline for normalized artifacts, chunks, embeddings, status, and audit events.
- Query layer that retrieves chunks and answers with citations and evidence labels.
- UI for Sources, Memory, Ask, and artifact details.

### Phase 2: Persistent Memory and Operational Graph

- Persist Phase 1 memory through Prisma/Postgres behind repository interfaces.
- Store query results, audit logs, chunks, embedding metadata, graph nodes, graph edges, and graph evidence.
- Extract deterministic demo graph entities and relationships with source evidence.
- Show graph stats, entity details, low-confidence relationships, and the required Customer -> Feature Request -> Meeting/Artifact -> Decision -> Task/Issue -> CodeChange chain.
- Add graph-aware query support with citations and graph audit logs.

### Phase 2.5: Postgres Persistence Gate

- Verify local Postgres setup with Docker and `DATABASE_URL`.
- Run Prisma migrations against Postgres.
- Seed and sync demo memory into Postgres.
- Extract graph data from Postgres-backed memory.
- Keep file fallback explicit and development-only.
- Add smoke coverage for persisted memory, graph, query, and audit data.

### Phase 3: Closed-Loop Intelligence

- Generate weekly operating reports from memory and graph evidence.
- Generate intelligence alerts for promises, repeated issues, roadmap mismatches, blocked work, orphan decisions, stale tasks, high-risk customers, and disconnected engineering work.
- Calculate explainable customer, project, delivery, support, and promise risk scores.
- Store feedback and use it to adjust future alert confidence.
- Upgrade Ask with intelligence questions, citations, graph evidence, and confidence labels.

### Phase 4: Permissioned Agent Execution

- Propose evidence-backed actions from alerts and risks.
- Preview, edit, approve, reject, and execute demo-safe actions.
- Enforce placeholder permissions for proposing, editing, approving, and executing actions.
- Keep all third-party execution behind action adapters.
- Record full audit trails for action decisions and mock execution.

### Phase 5: Company Command Center

- Compose memory, graph, intelligence, actions, reports, and audit into a unified command center.
- Add operating workflows for leadership review, product planning, sprint planning, customer risk review, support escalation review, roadmap evidence review, postmortems, and investor update prep.
- Add role-based operating views for Founder, Product, Engineering, Customer Success, Support, and Sales.
- Add Agent Workspace for evidence-backed operating tasks that can propose actions but never execute without approval.
- Add Activity and Settings centers for trust, runtime status, permission posture, retention placeholders, and demo/mock integration mode.
- Add YC/demo mode orchestration that proves this is an operating system, not only enterprise search.

### Phase 6: YC and Real-World Readiness

- Polish `/demo`, `/pitch`, and `/demo/script` for YC and early-user conversations.
- Add request-aware auth foundation with trusted-header identity, organization support, role mapping, route protection, and demo fallback.
- Harden multi-organization boundaries and source permission enforcement with tests.
- Add a real-ready GitHub token adapter for issue and pull request ingestion.
- Improve retrieval ranking with vector, keyword, recency, source type, graph relevance, and confidence signals.
- Expand trust surfaces with audit filters, integration status/error visibility, demo labels, settings posture, and demo script limitations.

### Phase 7: Real Design Partner Readiness

- Add signed-cookie login/logout for one real workspace while preserving demo mode and trusted-header auth.
- Improve `/sources` with real GitHub setup, connection test, sync status, error visibility, disconnect, and clear demo/real/coming-soon separation.
- Keep real-data ingestion organization-scoped with token permission warnings and initial sync limits.
- Add retrieval evaluation data and `npm run eval:retrieval`.
- Add deployment readiness docs and YC application/demo recording drafts.
- Strengthen tests for auth sessions, route protection, GitHub normalization/error handling, org isolation, health, docs, and eval wiring.

### Phase 8A: Trust, Deployment, and First Real GitHub Proof

- Add `/trust`, trust/security docs, incident response, and subprocessor documentation.
- Expand `/api/health` with deployment readiness, required env checks, real-data ingestion status, domain posture, and warnings.
- Keep `/sources`, `/qa`, and `/proof` focused on one safe read-only GitHub repo proof.
- Surface plaintext token storage, demo/dev auth, and database-default encryption limitations clearly.
- Preserve demo mode while making design-partner readiness visible and testable.
