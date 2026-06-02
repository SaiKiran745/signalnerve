# SignalNerve Deployment Readiness

## Required environment

```bash
NEXT_PUBLIC_APP_URL="https://app.signal-nerve.com"
MARKETING_DOMAIN="signal-nerve.com"
APP_DOMAIN="app.signal-nerve.com"
DATABASE_URL="postgresql://..."
MEMORY_REPOSITORY="prisma"
AUTH_MODE="required"
AUTH_PASSWORD="replace-for-first-design-partner"
AUTH_SESSION_SECRET="long-random-secret"
GITHUB_INITIAL_SYNC_LIMIT="50"
GITHUB_INGEST_COMMENTS="false"
ALLOW_REAL_GITHUB_INGESTION="false"
```

## Optional GitHub setup

```bash
GITHUB_API_BASE_URL="https://api.github.com"
GITHUB_INITIAL_SYNC_LIMIT="50"
GITHUB_INGEST_COMMENTS="false"
```

GitHub tokens are entered through `/sources`. Use fine-grained read-only tokens scoped to a single repository with Issues and Pull Requests read access. For a controlled local or design-partner workspace, set:

```bash
ALLOW_REAL_GITHUB_INGESTION="true"
```

Token storage is plaintext in this readiness build. Do not use broad personal tokens; use a short-lived, repo-scoped token until encrypted secret storage is added.

Minimum GitHub permissions:

- Repository metadata: read
- Issues: read
- Pull requests: read
- Contents: read only if future file/content ingestion is enabled

## Database setup

```bash
npm install
npm run db:migrate
npm run db:generate
```

Use hosted Postgres with pgvector where possible:

- Neon
- Supabase
- Railway
- Render/Fly.io managed or attached Postgres

The app keeps a fallback vector-data path, but production should use Postgres.

## Auth setup

Phase 7 includes signed-cookie auth for one design partner workspace and keeps trusted-header auth available for a future Clerk/Auth.js/Supabase deployment.

For local demo mode:

```bash
AUTH_MODE="demo"
```

For protected deployment:

```bash
AUTH_MODE="required"
```

## Health and smoke

```bash
npm run build
npm run smoke:postgres
npm run eval:retrieval
npm run eval:github
```

Health endpoint:

```bash
curl https://app.signal-nerve.com/api/health
```

It reports app status, DB status, storage mode, auth mode, integration mode, real-data ingestion status, current phase, required environment variable presence, deployment domains, readiness, and warnings.

## Domain setup

- `signal-nerve.com`: marketing/pitch site or external landing page.
- `app.signal-nerve.com`: private SignalNerve application.
- Do not put secrets into `NEXT_PUBLIC_*` variables. Only app URL and truly public config should use that prefix.

## Vercel checklist

- Set all env vars.
- Use managed Postgres with pgvector.
- Run `npm run db:migrate` before first traffic.
- Set `AUTH_MODE=required`.
- Set `AUTH_SESSION_SECRET` to a long random value.
- Point `app.signal-nerve.com` to the app deployment.
- Keep `signal-nerve.com` for the marketing surface.
- Confirm `/api/health`.
- Log in at `/login`.
- Connect GitHub at `/sources`.
- Inspect real-source ingestion quality at `/qa`.
- Show the combined design-partner proof page at `/proof`.
- Review `/trust` and `/settings`.
- Run `/demo` only when demo data is acceptable for the environment.

## Render/Fly.io checklist

- Provision Postgres with pgvector.
- Set env vars on the service.
- Run release command: `npm run db:migrate && npm run db:generate`.
- Start command: `npm run build && npm start` once a production start script is added.
- Run smoke and retrieval eval against the deployed URL.

## Production checklist

- Hosted Postgres with backups enabled.
- `AUTH_MODE=required`.
- Real auth provider or signed-cookie workspace login configured.
- Encrypted GitHub token storage added before broad production.
- `ALLOW_REAL_GITHUB_INGESTION=true` only in controlled workspaces.
- Fine-grained read-only GitHub token for one repo.
- `/api/health` returns database `ok`.
- `/trust`, `/settings`, `/activity`, `/qa`, and `/proof` reviewed.
- `npm run smoke:postgres`, `npm run eval:retrieval`, and `npm run eval:github` pass.
- Incident response and subprocessor docs reviewed.
