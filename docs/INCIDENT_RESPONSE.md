# Incident Response

This is the initial incident response plan for controlled design-partner use.

## Severity levels

- Critical: confirmed unauthorized access, token exposure, cross-organization data exposure, or destructive data loss.
- High: suspected unauthorized access, failed isolation control, or persistent source-ingestion error affecting trusted output.
- Medium: incorrect evidence, broken audit logging, stale health checks, or degraded ingestion.
- Low: UI-only issue or documentation mismatch.

## First response checklist

1. Stop affected ingestion or action execution paths.
2. Preserve audit logs, source connection metadata, and relevant request logs.
3. Identify affected organization IDs, source connections, artifacts, and users.
4. Revoke affected GitHub tokens if token exposure is suspected.
5. Disable `ALLOW_REAL_GITHUB_INGESTION` if real ingestion should pause.
6. Verify `/api/health`, `/activity`, `/qa`, and `/proof`.
7. Notify affected design partner contacts with facts, impact, and next steps.

## Recovery

- Rotate secrets and tokens.
- Patch the issue and rerun tests, build, smoke, and eval commands.
- Re-ingest affected sources only after confirming scope and permissions.
- Record a post-incident report with timeline, root cause, impact, and prevention work.

## Evidence to collect

- Audit log rows for the affected organization.
- SourceConnection config without exposing secrets.
- SourceArtifact IDs and external IDs.
- Query and QueryResult IDs.
- Action approval/execution records if applicable.
- Health endpoint output and deployment logs.

## Current limitations

This plan is not a substitute for a production incident management process. Pager rotation, formal customer notification SLAs, and security review workflows should be added before broad deployment.
