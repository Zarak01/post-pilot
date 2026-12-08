# PostPilot — Architecture

**Status:** Approved implementation direction; implementation pending verification
**Version:** 1.0

## 1. Purpose

PostPilot is a web application for creating, adapting, organizing, scheduling and publishing content to multiple authorized social media accounts. The first release targets an individual managing multiple accounts. Future team workspaces should remain possible without adding complex team permissions to the first release.

This is the current implementation reference. `SYSTEM_ARCHITECTURE.md` is retained as an earlier proposal. Where the documents differ, this document records the current direction.

## 2. Technology decisions

| Concern | Current direction |
|---|---|
| Web client | React + Vite |
| Language | JavaScript ES modules |
| Styling | Tailwind CSS or one consistent organized CSS approach |
| API | Node.js + Express |
| API style | Versioned REST under `/api/v1` |
| Database | PostgreSQL |
| ORM | Prisma |
| Background jobs | BullMQ + Redis |
| AI | Provider adapter around an LLM API |
| Social integrations | Official platform API adapters |
| Source control | GitHub |

The frontend, API and worker have separate runtime responsibilities. Secrets and privileged external API calls remain server-side. Hosting and AI providers are deployment decisions, not assumed existing services.

## 3. System components

**Web application:** React client for authentication, dashboard, content library, editor, AI generation, previews, calendar, connected accounts, publishing history and settings. It communicates through the authenticated REST API and never stores platform tokens or AI secrets.

**API and application services:** Express routes validate requests and delegate business rules to services. Services enforce ownership, coordinate database changes, invoke AI and platform adapters, and enqueue or cancel publishing work.

**Database:** PostgreSQL is the source of truth for users, accounts, content, destination targets, schedules, attempts, notifications and activity. Prisma manages schema access and migrations.

**Queue and worker:** BullMQ uses Redis to deliver asynchronous jobs to a continuously running Node.js worker. The worker loads authoritative records from PostgreSQL, rechecks eligibility, calls the platform adapter and persists the outcome. A queued job is not proof of publication. The browser need not remain open.

**External services:** AI and social networks are accessed through server-side adapters. Missing credentials, permissions or approvals must produce an explicit unavailable state, never simulated success.

## 4. Data model and relationships

- **User:** owns application data and timezone preferences.
- **SocialAccount:** belongs to a user and represents an authorized platform account; credentials are protected.
- **Post:** shared content idea and common metadata.
- **PostVariant:** platform-specific content derived from or associated with a post.
- **PostTarget:** associates a variant with a destination account and tracks its independent schedule and status.
- **PublishAttempt:** records each external attempt, outcome, timestamps and safe diagnostic information. BullMQ jobs reference `PostTarget` records; the queue is not represented by a separate Prisma `PublishJob` model.
- **Notification:** records user-facing events.
- **ActivityLog:** records relevant actions without storing secrets.

A post can have multiple variants and targets. Every target has its own status and attempt history. A multi-account post can succeed on one destination and fail on another. Aggregate status in the interface must be derived from target states and must not conceal partial failure.

Use foreign keys, indexes, ownership checks, uniqueness constraints and deliberate deletion rules. Disconnecting an account must not silently erase content or publication history. Exact Prisma fields and constraints will be finalized before feature implementation.

## 5. Content and AI data flow

1. The user creates a post manually or submits a brief to the AI service.
2. The API validates the request and invokes the configured AI provider adapter.
3. The provider returns candidate content; the API validates and returns it as a draft.
4. The user reviews, edits and saves the post and platform-specific variants.
5. The user chooses destination accounts and explicitly schedules or initiates an available publication action.
6. The API validates each destination independently and persists its target state.

AI output is never published automatically. AI credentials remain server-side. Handle provider timeouts, rate limits, malformed output and configuration errors. The provider boundary should permit substitution without rewriting core workflows.

## 6. Social platform adapter boundary

Initial target platforms are LinkedIn, Instagram, Facebook and X. Each adapter implements a common internal contract while retaining platform-specific authorization and publishing behavior. The contract covers configuration and authorization status, scopes and OAuth callbacks, account discovery, supported capabilities, content/media validation, publication, credential refresh/revocation and transient/permanent error classification.

Use official APIs and current official documentation. Verify eligibility, scopes, formats, rate limits, app review and restrictions separately for each platform. Implement and verify integrations sequentially. An unconfigured adapter must report `NOT_CONFIGURED` or an equivalent explicit state. Never scrape, impersonate a browser or bypass platform restrictions.

## 7. Scheduling and worker lifecycle

Persist schedules in PostgreSQL. Store canonical timestamps in UTC and retain/display the user's selected timezone. Initially default to the browser-detected timezone, with a visible preference. Validate future times and handle daylight-saving transitions.

For each destination:
1. The API validates ownership, account authorization, content capability and schedule time.
2. It persists the target's scheduled state and job reference.
3. A BullMQ job is enqueued with a stable reference to the database record; PostgreSQL remains authoritative.
4. The worker claims due work and rechecks state, authorization and cancellation.
5. The worker invokes the platform adapter and records a separate attempt.
6. Only a confirmed platform response or supported verification process can mark the target `PUBLISHED`.
7. Dashboard and history expose the destination outcome.

Target lifecycle: `DRAFT → SCHEDULED → QUEUED → PUBLISHING → PUBLISHED`, with `FAILED` and `CANCELLED` states as appropriate. Validate transitions. Rescheduling and cancellation must prevent stale queued jobs from publishing.

Use stable idempotency keys, database uniqueness/locking and state checks to reduce duplicate submissions. Apply bounded exponential backoff to transient errors, respect provider rate limits and stop retrying permanent errors such as invalid content or revoked authorization. Record attempt count, safe error category, timestamps and external post reference. Recover or reconcile interrupted work after worker restarts.

External APIs may not provide exactly-once guarantees. Do not promise absolute duplicate prevention where a provider offers no idempotency or reliable verification. Avoid blindly resubmitting ambiguous requests.

## 8. Status and history

Each `PostTarget` has its own status. A post with several targets may have mixed outcomes. `PublishAttempt` preserves individual attempt history rather than being replaced by the latest status. Distinguish queued work from confirmed publication. User-facing errors must not disclose secrets, tokens or stack traces.

## 9. Security boundaries

- Hash application passwords with a suitable password-hashing algorithm.
- Use secure HTTP-only session cookies where practical, with deliberate SameSite, Secure, CSRF and CORS configuration.
- Validate OAuth state and callback parameters; request only necessary scopes.
- Encrypt social tokens at rest using a server-side key; document key rotation.
- Keep AI keys, OAuth secrets, encryption keys and database/Redis credentials in environment configuration or a secrets manager.
- Never commit secrets or expose them in client bundles, API responses or logs.
- Validate inputs and enforce user ownership on every resource operation.
- Apply rate limits, safe error handling and appropriate content sanitization.
- Use HTTPS in deployed environments and restrict CORS to trusted origins.
- Preserve content/history when a social connection is disconnected, subject to documented retention rules.

## 10. API boundaries

All application endpoints live under `/api/v1`. Final contracts belong in `docs/API.md`. Planned resource groups include `/auth`, `/social-accounts`, `/posts`, `/ai/generate`, `/ai/adapt`, `/calendar`, `/publishing/history`, `/notifications` and `/dashboard/summary`. These are planned boundaries, not claims that endpoints exist.

## 11. Deployment topology

- React/Vite frontend on a frontend hosting service.
- Express API on a Node.js application host.
- Continuously running worker process/service.
- Managed PostgreSQL database.
- Managed Redis for BullMQ.
- Configured AI provider and approved social platform applications.

API and worker may share code but require independently managed runtime processes and operational visibility. A static frontend host alone cannot run durable scheduled publishing. Configure secrets, migrations, worker monitoring, backups and HTTPS.

## 12. Implementation sequence

1. Complete repository inspection and documentation readiness.
2. Establish workspace structure, scripts, linting, tests and environment templates.
3. Define Prisma schema, migrations and API contracts.
4. Implement authentication, sessions and user-scoped data access.
5. Implement content CRUD, variants, dashboard and editor.
6. Implement AI provider boundary and configured generation.
7. Implement calendar, BullMQ/Redis worker, target state machine, idempotency, retries and history.
8. Integrate and verify one social platform end to end.
9. Add further adapters sequentially based on actual access and eligibility.
10. Complete security, accessibility, responsive, failure-mode and deployment verification.

## 13. Deferred scope

Team workspaces and complex RBAC, advanced analytics, optimal-time prediction, bulk campaigns, automated comments/DMs, native mobile apps, billing, email/push infrastructure and additional platforms are deferred. Keep extension points sensible without building these in the first release.

## 14. Verification discipline

A file being written is not a feature being implemented. Code inspection is not a successful build or test. A mock is not a live integration. Record actual commands, results and blockers. Mark unavailable credentials and approvals explicitly. Never claim successful publishing, testing or deployment without observed evidence.
