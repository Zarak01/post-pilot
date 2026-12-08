# PostPilot — Architecture

**Status:** Approved implementation direction; implementation pending verification  
**Version:** 1.0  
**Product:** AI-Powered Social Media Automation Platform

## 1. Product and architectural scope

PostPilot is a web application for creating, adapting, organizing, scheduling and publishing content to multiple authorized social media accounts. Its first release targets an individual managing multiple accounts. The design should permit future team workspaces without introducing complex team permissions into the initial release.

The system must provide persistent, user-owned content; explicit user control over publication; platform-specific validation; durable server-side scheduling; independently tracked outcomes for each destination; and secure handling of credentials.

This document is the current implementation reference. `SYSTEM_ARCHITECTURE.md` is retained as an earlier proposal and historical design record. Where the two differ, this document records the current direction.

## 2. Technology decisions

| Concern | Current direction | Responsibility |
|---|---|---|
| Web client | React + Vite | Responsive user interface |
| Language | JavaScript ES modules | Initial application language |
| Styling | Tailwind CSS or one consistent organized CSS approach | Shared visual system and responsive layout |
| API | Node.js + Express | Authentication, validation and application services |
| API style | Versioned REST (`/api/v1`) | Client/server contract |
| Database | PostgreSQL | Durable application records |
| ORM | Prisma | Data access and migrations |
| Background queue | BullMQ + Redis | Durable asynchronous publishing jobs |
| AI | Provider adapter around an LLM API | Draft generation and content adaptation |
| Social integrations | Official platform API adapters | Authorization, validation and publication |
| Source control | GitHub | Repository and change history |

The frontend, API and worker are separate runtime responsibilities. They may share code through workspace packages, but secrets and privileged external API calls remain server-side. Hosting providers and the AI provider are deployment decisions, not assumed existing services.

## 3. System components and boundaries

### Web application

The React client provides authentication screens, dashboard, content library, editor, AI generation controls, platform previews, calendar, connected accounts, publishing history and settings. It communicates with the backend through the versioned API. It does not hold platform access tokens, AI secrets or publishing credentials.

### API and application services

Express exposes authenticated REST endpoints. Route handlers validate requests and delegate business rules to application services. Services enforce ownership, coordinate database changes, invoke AI and platform adapters, and enqueue or cancel publishing work. External provider-specific details should not leak into the core content model.

### PostgreSQL and Prisma

PostgreSQL is the source of truth for users, social accounts, content, destination targets, schedules, attempts, notifications and activity. Prisma manages schema access and migrations. Important constraints and indexes must enforce ownership relationships, uniqueness and efficient due-job/history queries.

### Queue and worker

BullMQ uses Redis to deliver asynchronous jobs to a continuously running Node.js worker. The worker loads authoritative records from PostgreSQL, checks eligibility, calls the appropriate platform adapter, and persists the confirmed outcome. A queued job is not proof of publication. The browser does not need to remain open for scheduled work to run.

### External services

The AI provider and social networks are accessed from server-side adapters. Each integration must be configured and authorized independently. A missing credential, permission or platform approval must produce an honest unavailable/configuration state rather than a simulated success.

## 4. Data model and relationships

The initial relational model contains these principal entities:

- **User:** owns application data and preferences, including a display timezone.
- **SocialAccount:** belongs to a user and represents an authorized account on a platform. Stores protected credentials and authorization status.
- **Post:** represents the shared content idea, ownership and common metadata.
- **PostVariant:** contains platform-specific text/media metadata derived from or associated with a post.
- **PostTarget:** associates a variant with a destination social account and tracks that destination's schedule and publication status.
- **PublishJob:** records the durable work associated with a target and queue processing lifecycle.
- **PublishAttempt:** records each external publication attempt, outcome, timestamps and safe diagnostic information.
- **Notification:** records user-facing events such as publication outcomes or authorization problems.
- **ActivityLog:** records relevant application actions for traceability without storing secrets.

A post can have multiple variants and multiple targets. Every target has an independent status and attempt history. A multi-account post can therefore succeed on one destination and fail on another. Any aggregate status shown in the interface is derived from target states; it must not conceal partial failure.

Use foreign keys, indexes, ownership checks, uniqueness constraints and deliberate deletion rules. Disconnecting a social account must not silently erase the user's content or historical publication records. Exact Prisma fields and constraints will be finalized in the schema before feature implementation.

## 5. Content and AI data flow

1. A user creates a post manually or submits a brief to the AI service.
2. The API validates the request and invokes the configured AI provider adapter when generation is requested.
3. The provider returns candidate content; the API validates and returns it as a draft.
4. The user reviews, edits and saves the shared post and any platform-specific variants.
5. The user chooses destination accounts and explicitly schedules or initiates an available publication action.
6. The API validates each target independently and persists the corresponding target state.

AI output is never published automatically. AI credentials remain server-side. Provider timeouts, rate limits, malformed output and configuration errors must be handled explicitly. The provider boundary should allow a different model or service to be substituted without changing core post workflows.

## 6. Social platform adapter boundary

The initial target platforms are LinkedIn, Instagram, Facebook and X. Each adapter implements a common internal contract while preserving platform-specific authorization and publishing behavior. The contract should cover:

- Configuration and authorization status.
- Required scopes and authorization URL/callback handling.
- Account discovery and supported capabilities.
- Content and media validation.
- Publication and interpretation of confirmed provider responses.
- Credential refresh, revocation and disconnection where supported.
- Classification of transient and permanent errors.

Use official APIs and current official documentation. Verify account eligibility, scopes, supported formats, rate limits, app review and publication restrictions separately for each platform. Implement and verify integrations sequentially, beginning with the platform that is feasible with available access. Never scrape, impersonate a browser or bypass platform restrictions. An unconfigured adapter must report `NOT_CONFIGURED` or an equivalent explicit state; it must never report a mock publication as real.

## 7. Scheduling and worker lifecycle

All schedules are persisted in PostgreSQL. Store canonical timestamps in UTC and retain/display the user's selected timezone. The interface should use a visible timezone preference, initially defaulting to the browser-detected timezone. Validate future scheduling times and handle daylight-saving transitions explicitly.

For each destination:

1. The API validates ownership, account authorization, content capability and schedule time.
2. It persists the target's scheduled state and a durable job reference.
3. A BullMQ job is enqueued with a stable reference to the database record; the database remains authoritative.
4. The worker claims due work and rechecks target state, account authorization and cancellation before publishing.
5. The worker invokes the platform adapter and records a separate attempt.
6. Only a confirmed platform response or supported verification process can move the target to `PUBLISHED`.
7. The API/dashboard/history expose the resulting destination state.

The target lifecycle is `DRAFT → SCHEDULED → QUEUED → PUBLISHING → PUBLISHED`, with `FAILED` and `CANCELLED` terminal or recoverable states as appropriate. State transitions must be validated. Rescheduling and cancellation must update persistent state and prevent stale queued jobs from publishing.

Use stable idempotency keys, database uniqueness/locking and state checks to reduce duplicate submissions. Retries use bounded exponential backoff for transient errors, honor provider rate limits and `Retry-After` where applicable, and stop for permanent errors such as invalid content or revoked authorization. Record attempt count, safe error category, timestamps and any external post reference. Recover or reconcile interrupted work after worker restarts.

External APIs may not provide exactly-once guarantees. Do not promise absolute duplicate prevention where a provider offers no idempotency or reliable verification mechanism. Document residual uncertainty and avoid blindly resubmitting an ambiguous request.

## 8. Status and history semantics

Each `PostTarget` has its own status. A post with several targets may have mixed outcomes. `PublishAttempt` is append-oriented history of individual attempts; it is not replaced by the latest status. The system distinguishes queued work from an actual provider-confirmed publication. Errors exposed to users must be useful but must not disclose secrets, tokens, stack traces or sensitive provider payloads.

## 9. Security boundaries

- Hash application passwords with a suitable password-hashing algorithm.
- Use secure HTTP-only session cookies where practical, with deliberate SameSite, Secure, CSRF and CORS configuration.
- Validate OAuth state and callback parameters; request only necessary scopes.
- Encrypt social access/refresh tokens at rest using a server-side encryption key and document key rotation.
- Keep AI keys, OAuth secrets, encryption keys and database/Redis credentials in environment configuration or a secrets manager.
- Never commit real secrets or expose them in client bundles, API responses or logs.
- Validate inputs at API boundaries and enforce user ownership on every resource operation.
- Apply rate limits, safe error handling and appropriate content sanitization.
- Use HTTPS in deployed environments and restrict CORS to trusted origins.
- Preserve content/history when a social connection is disconnected, subject to documented retention and deletion rules.

## 10. API boundaries

All application endpoints live under `/api/v1`. Final request/response schemas and status codes are documented in `docs/API.md` as implementation proceeds. Planned resource groups include:

- `/auth` — registration, login, logout and current user.
- `/social-accounts` — list, connect, callback, disconnect and status.
- `/posts` — create, read, update, delete and manage variants/targets.
- `/ai/generate` and `/ai/adapt` — draft generation and platform adaptation.
- `/calendar` — scheduled targets in a date range.
- `/publishing/history` — destination outcomes and retry/cancel operations.
- `/notifications` — user-facing events.
- `/dashboard/summary` — persisted dashboard aggregates.

These are planned boundaries, not claims that the endpoints already exist.

## 11. Deployment topology

The intended production topology has independently deployable components:

- React/Vite web frontend on a static/frontend hosting service.
- Express API on a Node.js application host.
- Continuously running worker process/service using the same application codebase.
- Managed PostgreSQL database.
- Managed Redis instance for BullMQ.
- Configured AI provider and approved social platform applications.

The API and worker may share a repository and common packages but must have independently managed runtime processes and health/operational visibility. A static frontend host alone cannot run durable background publishing. Production deployment must configure secure environment variables, database migrations, Redis connectivity, worker monitoring, backups and HTTPS.

## 12. Implementation sequence

1. Complete repository inspection and documentation readiness.
2. Establish workspace structure, scripts, linting/formatting, tests and environment templates.
3. Define Prisma schema, migrations and versioned API contracts.
4. Implement authentication, sessions and user-scoped data access.
5. Implement content CRUD, variants, dashboard and editor.
6. Implement the AI provider boundary and configured generation workflow.
7. Implement calendar, BullMQ/Redis worker, destination state machine, idempotency, retries and history.
8. Integrate and verify one social platform end to end.
9. Add further adapters sequentially based on actual platform access and eligibility.
10. Complete security, accessibility, responsive, failure-mode and deployment verification.

## 13. Deferred scope

Team workspaces and complex RBAC, advanced analytics, optimal-time prediction, bulk campaigns, automated comments/DMs, native mobile applications, billing, email/push infrastructure and additional platforms are deferred. Keep extension points sensible, but do not build these in the first release.

## 14. Verification and status discipline

A file being written is not a feature being implemented. Code inspection is not a successful build or test. A configured mock is not a live integration. Record actual commands, results and blockers. Mark unavailable credentials, approvals and external dependencies explicitly. Never claim successful publishing, testing or deployment without corresponding observed evidence.
