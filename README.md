# SignalNerve

> **Status: in progress.** SignalNerve is an early-stage project under active development. Integrations run on demo adapters and mock AI providers by default, and the first real source being built is a read-only GitHub pilot. Some code and UI still use the working name "Company Brain".

SignalNerve is an AI-native operating-intelligence layer for teams. It is designed to collect activity from company tools such as GitHub, Slack and Linear, structure it into searchable memory and an operational graph, answer questions with source citations, flag blockers and operational gaps, and propose actions that run only after a person approves them.

**Stack:** Next.js (App Router), TypeScript, Prisma, PostgreSQL, Vitest, Docker Compose.

## Current Scope

This repository contains the production-oriented foundation, durable memory layer, operational graph, closed-loop intelligence layer, permissioned action layer, company command center, and Phase 7 design-partner readiness work for the real product:

- Next.js App Router with TypeScript.
- Company command center plus Memory, Ask, Sources, Reports, Alerts, Actions, Graph, Workflows, Agent Workspace, Activity, Settings, role views, and Agents routes.
- Prisma schema and migration for Postgres.
- Initial entities: Organization, User, SourceConnection, SourceArtifact, ArtifactChunk, EmbeddingRecord, Query, QueryResult, and AuditLog.
- Auth placeholder with scoped permissions.
- AI provider abstraction with mock cited-answer and embedding providers.
- Integration adapter abstraction with demo adapters for Slack, GitHub, Linear, Jira, Notion, and meeting transcripts.
- Ingestion pipeline that fetches artifacts, normalizes them, chunks text, creates embeddings, records status, and writes audit events.
- Query endpoint that retrieves relevant chunks and answers with citations plus evidence labels.
- Persistent memory repository. Prisma/Postgres is used when `DATABASE_URL` is configured; an explicit file repository fallback keeps local demos working before Postgres is started.
- Operational graph extraction for customers, feature requests, meetings, decisions, tasks, issues, code changes, promises, risks, and follow-ups.
- Weekly operating reports persisted with section evidence and source citations.
- Intelligence alerts for unresolved promises, repeated issues, roadmap mismatches, blocked work, orphan decisions, stale tasks, high-risk customers, and disconnected engineering work.
- Explainable risk scores for customer, project, delivery, support, and promise risk.
- Alert feedback and status workflows with audit logs.
- Permissioned action proposals with evidence, previews, editable payloads, approval/rejection, mock execution, execution results, and audit trails.
- Demo-safe action adapters for Linear, Jira, Slack, email, Notion, and report recommendations. No real third-party action is silently executed.
- Operating workflow system for leadership review, product planning, sprint planning, customer risk review, support escalation review, roadmap evidence review, postmortem generation, and investor update prep.
- Role-based operating views for Founder, Product, Engineering, Customer Success, Support, and Sales.
- Agent workspace for evidence-backed operating tasks. It can propose actions, but execution still requires approval.
- Demo mode orchestration that seeds sources, extracts graph, generates intelligence, calculates risks, creates a report, proposes actions, runs a workflow, and records an audit trail.
- YC-ready guided demo at `/demo`, internal pitch page at `/pitch`, and demo script at `/demo/script`.
- Request-aware auth foundation with trusted-header identity, organization support, admin/operator/viewer role mapping, protected-route middleware, and local demo fallback.
- Real-ready GitHub token adapter for issue/PR ingestion behind the same integration interface as demo adapters.
- Design-partner login at `/login` with signed cookie sessions, workspace selection, and role selection.
- GitHub source setup UX at `/sources` for token/repository connection testing, sync, status, errors, and disconnect.
- Hybrid retrieval ranking using vector similarity, keyword overlap, recency, source type, graph relevance, and evidence confidence with fallback-safe behavior.
- Retrieval eval dataset and `npm run eval:retrieval`.
- Background job abstraction with an in-memory queue.
- Audit event abstraction.
- Linting, formatting, and unit tests.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy environment variables:

   ```bash
   cp .env.example .env
   ```

3. Start local Postgres.

   Recommended Docker path:

   ```bash
   docker compose up -d postgres
   ```

   This uses `pgvector/pgvector:pg16`, creates a `company_brain` database, and exposes Postgres on `localhost:5433` to avoid conflicts with other local databases.

   Homebrew Postgres also works if `pgvector` is installed and the database exists:

   ```bash
   createdb company_brain
   psql company_brain -c 'CREATE EXTENSION IF NOT EXISTS vector;'
   ```

4. Generate the Prisma client:

   ```bash
   npm run db:generate
   ```

5. Apply the schema:

   ```bash
   npm run db:migrate
   ```

6. Run the app:

   ```bash
   npm run dev
   ```

The app runs at `http://localhost:3000`.

## Database Commands

```bash
npm run db:setup
npm run db:migrate
npm run db:generate
npm run db:reset
npm run smoke:postgres
npm run eval:retrieval
```

`smoke:postgres` expects the app to be running with `DATABASE_URL` set and `MEMORY_REPOSITORY=prisma`. It runs the Company Brain demo through the API, verifies the command center narrative, extracts graph-backed intelligence, generates alerts, recalculates risk scores, generates a weekly report, proposes safe actions, runs an operating workflow, approves and executes one mock action, asks an operating-system-level question, and verifies persisted row counts for memory, graph, reports, alerts, risks, actions, workflows, workflow evidence, queries, and audit logs.

## Verification

```bash
npm run lint
npm run test
npm run build
```

## API Routes

- `GET /api/health` returns service readiness.
- `/trust` explains SignalNerve trust/security posture, current limitations, and evidence policy.
- `/qa` shows real GitHub ingestion quality for founder/customer debugging.
- `/proof` shows demo and real-data proof for YC/design-partner calls.
- `GET /api/command-center` returns the unified company command center summary.
- `GET /api/auth/session` returns the current real trusted-header or demo fallback session and records an audit event.
- `POST /api/auth/login` creates a signed cookie session for one design partner workspace.
- `POST /api/auth/logout` clears the signed cookie session.
- `GET /api/sources` returns registered integration adapters.
- `POST /api/sources/github` configures and tests one real-ready GitHub repository.
- `DELETE /api/sources/github` disconnects GitHub for the current organization.
- `POST /api/sources/sync` syncs one demo source or all demo sources.
- `POST /api/demo/seed` resets and seeds demo company memory.
- `POST /api/demo/run` runs the full labeled demo flow and returns the command center summary.
- `GET /api/memory` returns ingested artifacts.
- `GET /api/memory/:artifactId` returns one artifact and its chunks.
- `POST /api/memory/query` asks a natural language question across company memory.
- `GET /api/reports` lists weekly operating reports.
- `POST /api/reports` generates a weekly operating report from memory and graph evidence.
- `GET /api/reports/:reportId` returns a persisted report with section evidence.
- `GET /api/alerts` lists intelligence alerts.
- `POST /api/alerts` generates evidence-backed intelligence alerts.
- `GET /api/alerts/:alertId` returns one alert with evidence and feedback.
- `PATCH /api/alerts/:alertId` updates alert status and records feedback.
- `GET /api/risks` lists explainable risk scores.
- `POST /api/risks` recalculates risk scores.
- `POST /api/risks/:riskScoreId/actions` proposes actions for one risk score.
- `GET /api/actions` lists proposed actions.
- `POST /api/actions` proposes evidence-backed actions from alerts and risks.
- `GET /api/actions/:actionId` returns one action with evidence, approvals, and executions.
- `PATCH /api/actions/:actionId` edits payload, approves, rejects, or executes an approved mock action.
- `POST /api/alerts/:alertId/actions` proposes actions for one alert.
- `GET /api/workflows` lists operating workflows and recent workflow runs.
- `POST /api/workflows` runs one operating workflow.
- `GET /api/workflows/:workflowId` returns one workflow definition.
- `GET /api/workflows/runs/:runId` returns a persisted workflow run with steps, evidence, related actions, and audit trail.
- `POST /api/agent` runs an evidence-backed operating task in the agent workspace.
- `GET /api/activity` returns the audit/activity center feed.
- `GET /api/settings` returns organization, runtime, placeholder role, permission, retention, approval, and integration mode settings.
- `GET /api/roles/:role` returns a role-specific operating view.
- `GET /api/intelligence/dashboard` returns active alerts, top risks, latest report, and next actions.
- `GET /api/audit` returns in-memory audit events for the current process.
- `GET /api/jobs` returns queued background jobs.

## Demo Flow

1. Open `http://localhost:3000` or the port printed by Next.js.
2. Open `/demo` and click `Run Company Brain Demo`.
3. Review the demo narrative: data captured, memory created, graph extracted, problem detected, action proposed, and audit trail recorded.
4. Go to Memory to inspect normalized artifacts.
5. Open an artifact to view metadata and chunks.
6. Go to Ask and try:
   - What decisions were made this week?
   - What is blocking engineering?
   - What customer issues appeared repeatedly?
   - What changed in the product roadmap?
   - What promises were made but not followed up?
7. Go to Graph and confirm the chain view shows Customer -> Feature Request -> Meeting/Artifact -> Decision -> Task/Issue -> CodeChange.
8. Go to Alerts. Open an alert, acknowledge/resolve/dismiss it, and mark feedback.
9. Go to Reports and open the latest generated weekly report.
10. Go to Actions. Open an action, inspect the preview and evidence, edit the JSON payload, approve it, then execute the mock action.
11. Go to Workflows. Run a weekly leadership review or product planning workflow, then open the run to inspect sections, evidence, related alerts, risks, and actions.
12. Go to Agent Workspace and run an operating task such as `prepare product planning brief`.
13. Open role views such as Founder, Product, Engineering, Customer Success, Support, and Sales to see filtered priorities.
14. Open Activity to inspect ingestion, graph, report, alert, feedback, action, workflow, and demo audit events.
15. Open Settings to verify runtime storage mode, placeholder role, permission policy, approval policy, and demo/mock integration mode.
16. Open `/pitch` for the YC-style product narrative.
17. Open `/demo/script` for the two-minute script, five-minute script, YC talking points, architecture summary, and limitations.
18. Go to Ask and try:
    - What is going wrong this week?
    - What needs my attention?
    - Which customer promises are at risk?
    - What work is disconnected from customer value?
    - What should product prioritize based on evidence?
    - Which repeated issues have no owner?
    - Which decisions have no follow-up?
    - Which projects are blocked?
    - What actions should I take next?
    - Which actions are waiting for approval?
    - Which alerts have proposed actions?
    - What actions were executed this week?
    - What should I focus on today?
    - Run my weekly leadership review.
    - Which risks have no actions?
    - Which actions are waiting on me?
    - Give me a founder-level company update.
    - Prepare a product planning brief.

## Database Notes

The Prisma schema targets Postgres and declares the `pgvector` extension for vector search. Phase 5 persists organizations, users, source connections, artifacts, chunks, embedding metadata, queries, results, audit logs, graph nodes, graph edges, graph evidence, operating reports, report sections, report evidence, intelligence alerts, alert evidence, alert feedback, risk scores, proposed actions, action evidence, approvals, executions, action templates, operating workflows, workflow runs, workflow steps, workflow evidence, and workflow/action links through repository interfaces.

Production and serious local verification should use:

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/company_brain?schema=public"
MEMORY_REPOSITORY="prisma"
```

The file repository is only an explicit development fallback. It is never the default runtime:

```bash
MEMORY_REPOSITORY="file"
```

The app header and `/api/health` show which storage runtime is active.

## Integration Notes

GitHub has a token-based real-ready adapter. Leave these empty for demo GitHub artifacts:

```bash
GITHUB_SYNC_TOKEN=""
GITHUB_SYNC_REPOSITORIES="owner/repo"
GITHUB_API_BASE_URL="https://api.github.com"
GITHUB_INITIAL_SYNC_LIMIT="50"
GITHUB_INGEST_COMMENTS="false"
```

For a design partner, open `/sources`, enter a fine-grained GitHub token and one repository in `owner/repo` form, then click `Connect GitHub` and `Sync repo`. Sync is organization-scoped, capped by `GITHUB_INITIAL_SYNC_LIMIT`, and errors are stored on the source connection.

When `GITHUB_SYNC_TOKEN` and `GITHUB_SYNC_REPOSITORIES` are set, GitHub issue and pull request ingestion can also use env-based setup. Slack, Linear/Jira, Notion, meetings, support, and email remain demo adapters behind the same boundaries.

Retrieval uses a hybrid ranker. pgvector is configured through Docker/Postgres, and the app keeps deterministic vector-data fallback for local development. `npm run eval:retrieval` checks recall@k, citation presence, insufficient-evidence behavior, and graph evidence presence over the demo dataset.

## Auth Notes

Local demo mode uses environment-backed fallback identity. `/login` creates a signed cookie session for one design partner workspace. For protected deployments, set:

```bash
AUTH_MODE="required"
```

Then run the app behind an auth provider/proxy that forwards:

```bash
x-company-brain-user-id
x-company-brain-org-id
x-company-brain-email
x-company-brain-role
```

Supported role labels are `admin`, `operator`, and `viewer`; internally they map to the existing permission-aware role model. Clerk/Auth.js/Supabase Auth can be wired into this seam without changing application-level permission checks.
