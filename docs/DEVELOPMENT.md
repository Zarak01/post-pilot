# PostPilot — Development Guide

**Status:** Initial workspace and manifests are present. Installation, database setup, builds and tests have not been executed or verified.  
**Project:** AI-Powered Social Media Automation Platform

## 1. Development prerequisites

The planned stack requires:

- A supported, current Node.js LTS release and npm.
- Git and access to the `Zarak01/post-pilot` GitHub repository.
- PostgreSQL for persistent application data.
- Redis for BullMQ background jobs.
- An editor capable of working with JavaScript/React projects.
- Optional provider credentials when implementing AI generation or a real social platform integration.

The root package manifest currently requires Node.js >=22 and npm >=10. Check the package manifests for declared dependency versions. Do not assume PostgreSQL, Redis, provider credentials or platform approvals are already configured.

## 2. Repository and workspace direction

The intended structure is a JavaScript monorepo. Adapt it to the inspected repository rather than overwriting existing files:

```text
post-pilot/
  README.md
  PROJECT_BRIEF.md
  package.json
  .gitignore
  .env.example
  apps/
    web/          # React + Vite frontend
    api/          # Express REST API
    worker/       # BullMQ worker process
  packages/
    shared/       # Shared validation/types/constants where useful
  prisma/
    schema.prisma
    migrations/
  docs/
    SYSTEM_ARCHITECTURE.md
    ARCHITECTURE.md
    DEVELOPMENT.md
    API.md
    PLATFORM_INTEGRATIONS.md
```

The root workspace, app/package directories and initial manifests are present. The listed structure is a mixture of existing files and planned additions; in particular, migrations and some documentation files may not exist yet. Keep the implementation as simple as practical.

## 3. Environment configuration

The repository contains `.env.example` with variable names and safe placeholders. Never place real credentials in the repository. Expected configuration categories include:

| Category | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection for BullMQ |
| `SESSION_SECRET` | Application session signing secret |
| `TOKEN_ENCRYPTION_KEY` | Server-side encryption of social credentials |
| `WEB_URL` | Public frontend origin |
| `API_URL` | Public API origin |
| AI provider/model/key variables | Server-side AI provider configuration |
| Platform OAuth client IDs/secrets/callback URLs | Per-platform authorization configuration |

Use strong, independently generated secrets in local/deployed environments. Keep `.env` files ignored by Git. Validate required configuration at process startup and fail clearly when a required service is unavailable. Optional integrations should report an explicit not-configured state rather than preventing unrelated development.

## 4. Planned setup workflow

The following commands reflect the current root workspace scripts and files. They are setup instructions, not evidence that dependencies have been installed, the database configured, migrations applied or applications run. Review the environment requirements before starting services.

```bash
# Clone the repository and enter it
git clone https://github.com/Zarak01/post-pilot.git
cd post-pilot

# Install dependencies after the root package manifest exists
npm install

# Create a local environment file from the safe template
cp .env.example .env

# After Prisma is configured, generate the client
npx prisma generate

# After a valid schema and database are configured, apply migrations
npx prisma migrate dev

# Start the web app, API and worker using scripts defined in package.json
npm run dev
```

Do not run database migrations against production from a local development workflow. Use reviewed deployment migrations and a backup/rollback plan.

## 5. Planned development scripts

The root scripts should eventually provide clear commands for the web client, API and worker, for example:

- `npm run dev` — start the local development processes.
- `npm run dev:web` — start the Vite frontend.
- `npm run dev:api` — start the Express API.
- `npm run dev:worker` — start the BullMQ worker.
- `npm run build` — build production frontend and other required packages.
- `npm run lint` — run configured lint checks.
- `npm run format:check` — check formatting.
- `npm test` — run the configured test suites.

These script names are proposals until implemented in `package.json`. Document actual commands and package scripts when they exist; do not report planned commands as executed.

## 6. Database and migrations

Prisma schema changes should be deliberate and reviewed. Define user ownership, foreign keys, indexes, uniqueness constraints and deletion behavior before relying on the models in application code. Use migrations to evolve PostgreSQL; do not rely on an untracked manual database change. Test migrations against a disposable development/test database before production use.

The database is authoritative for posts, destination states, schedules and publication history. Redis/BullMQ transports background work; it must not become the only record of a scheduled post or its outcome.

## 7. Testing strategy

Build tests alongside each phase rather than postponing all verification until the end.

### Unit tests
- Request validation and platform-specific content constraints.
- Target status transitions and retry classification.
- Timezone conversion, future-time validation and daylight-saving edge cases.
- Idempotency-key generation and duplicate-work safeguards.

### API tests
- Registration, login, logout and current-user behavior.
- Authorization and cross-user resource isolation.
- Post, variant and target CRUD.
- Scheduling, cancellation and history endpoints.

### Worker tests
- Due-job processing and state rechecks.
- Duplicate delivery/idempotency behavior.
- Transient retry and permanent failure behavior.
- Cancellation, interrupted work and worker restart recovery.

### Adapter tests
- Successful provider response handling.
- Rate limits and retry-after behavior.
- Expired/revoked authorization.
- Invalid content and permanent provider rejection.
- Missing configuration and unsupported capabilities.

### Frontend tests and manual checks
- Main user flows and form validation.
- Loading, empty, success and error states.
- Responsive layouts and keyboard accessibility.
- Clear platform/account selection, schedule timezone and per-destination outcomes.

Mocks may be used in automated tests and clearly labeled demonstrations. They must never be presented as a real connected account or successful live publication. Maintain a separate manual checklist for real platform integration verification.

## 8. Platform integration workflow

For each platform, consult current official developer documentation before implementation. Confirm app registration, account eligibility, scopes, review/approval requirements, content types, media rules, rate limits and callback configuration. Implement one complete integration at a time and record tested capabilities and limitations in `docs/PLATFORM_INTEGRATIONS.md`.

If credentials or approval are unavailable, implement the adapter boundary, configuration checks, explicit UI state and tests. Mark the real integration as awaiting configuration; do not bypass platform restrictions or simulate success.

## 9. Security and operational practices

- Never commit `.env`, access tokens, OAuth secrets, encryption keys or production credentials.
- Enforce authentication and ownership checks in the API, not only in the frontend.
- Keep provider calls and secret-bearing operations server-side.
- Protect social tokens at rest and avoid logging secrets or sensitive payloads.
- Configure secure cookies, CSRF protection, strict CORS and rate limiting.
- Use safe, consistent API errors; do not expose stack traces to clients.
- Provide API and worker health/readiness checks and structured operational logs.
- Monitor queue failures and worker availability; retain publishing attempts for diagnosis.
- Plan database backups and recovery before production deployment.

## 10. Deployment responsibilities

The intended deployment separates the frontend, API and continuously running worker. Provision PostgreSQL and Redis, configure environment secrets, apply reviewed migrations, configure HTTPS and OAuth callback URLs, and verify that the worker remains active independently of browser sessions. A frontend deployment alone does not provide scheduled publishing.

Do not publish a deployment claim until the deployed URL, health checks, database connectivity, worker processing and relevant user flows have actually been verified.

## 11. Phase checklist

- [ ] Phase 0 — Repository inspected; architecture and development documentation agree; README provides the project entry point.
- [ ] Phase 1 — Foundation, workspace scripts, environment template, lint/test setup, Prisma/PostgreSQL connection and health endpoints.
- [ ] Phase 2 — Authentication, secure sessions, user-scoped schema and core CRUD APIs.
- [ ] Phase 3 — Dashboard, content library/editor, variants, previews and configured AI generation.
- [ ] Phase 4 — Database-backed calendar, BullMQ/Redis worker, destination state machine, retries, cancellation and history.
- [ ] Phase 5 — One real official social integration verified end to end, then further adapters sequentially.
- [ ] Phase 6 — Security, accessibility, responsive behavior, tests, operational readiness and deployment verification.

Phase completion requires actual evidence for its acceptance criteria. Documentation readiness alone does not establish that the application has been implemented, built, tested or deployed.
