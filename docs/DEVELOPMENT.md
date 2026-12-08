# PostPilot — Development Guide

**Status:** Initial workspace and manifests are present. Installation, database setup, builds and tests have not been executed or verified.  
**Project:** AI-Powered Social Media Automation Platform

## 1. Development prerequisites

The planned stack requires:

- Node.js >=22 and npm >=10, as required by the root package manifest.
- Git and access to the `Zarak01/post-pilot` GitHub repository.
- PostgreSQL for persistent application data.
- Redis for BullMQ background jobs.
- An editor capable of working with JavaScript/React projects.
- Optional provider credentials when implementing AI generation or a real social platform integration.

Check the package manifests for declared dependency versions. Do not assume PostgreSQL, Redis, provider credentials or platform approvals are already configured.

## 2. Repository and workspace structure

The repository uses a JavaScript monorepo with npm workspaces. Its current structure includes:

```text
post-pilot/
  README.md
  package.json
  .gitignore
  .env.example
  apps/
    web/          # React + Vite frontend
    api/          # Express REST API
    worker/       # BullMQ worker placeholder
  packages/
    shared/       # Shared platform and status constants
  prisma/
    schema.prisma
    migrations/   # Migration files are not yet generated
  docs/
    SYSTEM_ARCHITECTURE.md
    ARCHITECTURE.md
    DEVELOPMENT.md
```

The workspace directories and initial manifests are present. Additional documentation such as `API.md` and `PLATFORM_INTEGRATIONS.md`, migration files and further application modules remain planned. Preserve existing work and keep the implementation as simple as practical.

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

## 4. Development setup workflow

These commands describe the current workspace setup. They are instructions, not evidence that dependencies have been installed, the database configured, migrations applied or applications run.

```bash
# Clone the repository and enter it
git clone https://github.com/Zarak01/post-pilot.git
cd post-pilot

# Install workspace dependencies
npm install

# Create a local environment file from the safe template
cp .env.example .env

# Configure DATABASE_URL and a reachable development PostgreSQL instance first
npm run db:generate
npm run db:migrate:dev

# Start the frontend and API
npm run dev

# Start the worker separately when Redis is configured
npm run dev:worker
```

The Prisma schema exists, but migration files have not been generated and the Prisma client/database setup have not been verified. The migration command requires a valid development database configuration. The worker entry point is currently a placeholder; starting it does not process publishing jobs. The root `dev` script starts the web app and API, not the worker.

Do not run database migrations against production from a local development workflow. Use reviewed deployment migrations and a backup/rollback plan.

## 5. Current development scripts

The root `package.json` currently declares these scripts:

- `npm run dev` — start the Vite frontend and Express API together.
- `npm run dev:web` — start the Vite frontend only.
- `npm run dev:api` — start the Express API only.
- `npm run dev:worker` — start the worker placeholder.
- `npm run build` — run available workspace build scripts; the web workspace currently provides the Vite build script.
- `npm run lint` — invoke workspace lint scripts when present. No workspace lint scripts are currently configured.
- `npm run test` — invoke workspace test scripts when present. No workspace test scripts are currently configured.
- `npm run format:check` — run the root Prettier check.
- `npm run db:generate` — generate the Prisma client.
- `npm run db:migrate:dev` — run Prisma development migrations.

The root lint and test commands use `--if-present`, so they can finish without running checks when no workspace scripts exist. A declared command is not proof that it has been executed successfully. No installation, build, lint, test, migration or runtime verification is claimed by this guide.

## 6. Database and migrations

The repository contains `prisma/schema.prisma` with the initial data models. Schema changes should be deliberate and reviewed. Define user ownership, foreign keys, indexes, uniqueness constraints and deletion behavior before relying on the models in application code. Use migrations to evolve PostgreSQL; do not rely on an untracked manual database change. Test migrations against a disposable development/test database before production use.

Migration files have not yet been generated, and database connectivity has not been verified. Generate and review migrations only after configuring a development database.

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

- [x] Phase 0 — Repository inspected; initial architecture and development documentation created; README provides the project entry point.
- [ ] Phase 1 — Foundation in progress. Workspace structure, manifests, environment template, initial frontend shell, API process-level health endpoint, worker placeholder and Prisma schema are present. Dependency installation, database connection, migrations, lint/test configuration, builds and runtime checks remain unverified or incomplete.
- [ ] Phase 2 — Authentication, secure sessions, user-scoped schema and core CRUD APIs.
- [ ] Phase 3 — Dashboard, content library/editor, variants, previews and configured AI generation.
- [ ] Phase 4 — Database-backed calendar, BullMQ/Redis worker, destination state machine, retries, cancellation and history.
- [ ] Phase 5 — One real official social integration verified end to end, then further adapters sequentially.
- [ ] Phase 6 — Security, accessibility, responsive behavior, tests, operational readiness and deployment verification.

Phase completion requires actual evidence for its acceptance criteria. Documentation readiness alone does not establish that the application has been implemented, built, tested or deployed.
