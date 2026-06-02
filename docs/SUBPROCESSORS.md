# Subprocessors

SignalNerve is not broadly production-hosted yet. For controlled local/design-partner use, expected subprocessors depend on deployment choices.

## Current/local development

- Local Postgres through Docker Compose.
- GitHub API when a repository is connected.
- Mock AI provider by default.

## Possible hosted deployment subprocessors

- Vercel or another app host.
- Neon, Supabase, Railway, Render, or another hosted Postgres provider.
- GitHub for connected repository metadata and artifacts.
- OpenAI, Anthropic, or Gemini only if a non-mock AI provider is explicitly configured.

## Not currently used by default

- Slack real API
- Linear/Jira real API
- Notion real API
- Email providers
- Customer support platforms

## Notes

Subprocessor commitments, DPAs, regional hosting, and data residency controls should be finalized before broad production use.
