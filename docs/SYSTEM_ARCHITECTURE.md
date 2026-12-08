# PostPilot — System Architecture

**Document status:** Proposed architecture v1.0  
**Project:** AI-Powered Social Media Automation Platform  
**Repository:** post-pilot

## 1. Architectural goals

PostPilot will provide one application for creating, adapting, organizing, scheduling and publishing social media content across multiple connected accounts.

The architecture must:
- Keep the core application independent of individual social platforms.
- Separate the user interface, business logic, persistence and background processing.
- Support platform-specific content variations and publishing capabilities.
- Keep scheduled publishing independent of a user's browser session.
- Prevent duplicate publishing when jobs are retried.
- Protect user accounts, OAuth tokens and API credentials.
- Allow AI providers and social integrations to be added or replaced without rewriting the core application.

## 2. Proposed technology stack

| Layer | Proposed technology | Responsibility |
|---|---|---|
| Frontend | React + Vite | Application interface and client-side interactions |
| Language | JavaScript | Initial application language |
| Styling | CSS or Tailwind CSS | Responsive interface and design system |
| Backend | Node.js + Express | API, authentication and business logic |
| Database | PostgreSQL | Persistent application data |
| Data access | Prisma ORM | Database models, queries and migrations |
| Background jobs | pg-boss | Durable scheduling and job processing using PostgreSQL |
| AI integration | Provider adapter | Content generation and rewriting |
| Social integrations | Platform adapters | OAuth and platform-specific publishing |
| Version control | Git + GitHub | Source control and collaboration |

Hosting providers and the final AI provider will be selected separately. The proposed stack is subject to validation during implementation planning.

## 3. High-level system architecture

The system is organized into the following components:

1. **Frontend application:** Displays the dashboard, content editor, calendar, connected accounts and publishing history.
2. **Backend API:** Authenticates requests, validates input and coordinates application services.
3. **Application services:** Implement content management, AI generation, scheduling and account management rules.
4. **PostgreSQL database:** Stores users, posts, account connections, schedules, jobs and publishing records.
5. **Background worker:** Processes due publishing jobs independently of the frontend.
6. **AI provider adapter:** Communicates with the configured AI service.
7. **Social platform adapters:** Handle each platform's authorization, validation and publishing API.

The frontend communicates with the backend through an authenticated REST API. The backend and background worker share application services and persistent data. External services are accessed from the server, not directly with secret credentials from the browser.

## 4. Backend modules

### 4.1 Authentication and users
- User registration and sign-in.
- Session or token-based authentication.
- Authorization checks on user-owned resources.
- Secure password handling and account management.

### 4.2 Social account management
- Initiate platform authorization.
- Handle OAuth callbacks and requested permissions.
- Store account identifiers and protected tokens.
- Detect expired or revoked authorization where supported.
- Support reconnection and disconnection.

### 4.3 AI content service
- Accept a topic, instructions, tone and target platform.
- Generate draft content through a configured AI provider.
- Generate platform-specific variations from a shared idea.
- Support regeneration and refinement.
- Keep provider-specific implementation behind a common interface.

AI-generated content remains a draft until the user reviews and chooses to schedule or publish it.

### 4.4 Content management service
- Create, retrieve, update and delete drafts.
- Store a shared content idea and its platform-specific variations.
- Validate required content for each selected destination.
- Track content status and ownership.

### 4.5 Scheduling service
- Accept a scheduled date and time for each destination.
- Validate that the destination account is connected and eligible.
- Persist the schedule and enqueue a durable background job.
- Support rescheduling and cancellation.
- Use a clearly defined timezone strategy and store timestamps consistently.

### 4.6 Publishing service
- Load the scheduled post and destination account.
- Select the appropriate platform adapter.
- Validate platform-specific requirements.
- Submit the post through the authorized API.
- Record the result and update the destination's publishing status.
- Handle transient failures, permanent failures and authorization errors separately.

### 4.7 Dashboard and activity service
- Aggregate real counts and upcoming schedules.
- Show recent publishing activity.
- Expose failed jobs and useful error information.
- Provide a consistent view of content across connected accounts.

## 5. Platform adapter design

Each platform integration will implement a shared internal contract while retaining its own API-specific behavior.

Conceptual adapter operations:
- `getAuthorizationUrl()` — begin account authorization.
- `handleOAuthCallback()` — process the authorization response.
- `validateContent()` — check destination-specific requirements.
- `publish()` — submit supported content.
- `refreshAuthorization()` — refresh credentials where supported.
- `disconnect()` — revoke or remove the connection where supported.

The initial target platforms are LinkedIn, Instagram, Facebook and X. Their API permissions, account eligibility, supported content types, rate limits and review requirements must be verified individually. The application must not represent an unsupported operation as available.

## 6. Core data model

The initial relational model is expected to contain:

- **User:** Application identity and account information.
- **SocialPlatform:** Supported platform definitions and integration metadata.
- **SocialAccount:** A user's authorized account on a platform.
- **Post:** Shared content idea and common metadata.
- **PostTarget:** A destination account and its platform-specific content variation.
- **ScheduledJob:** Durable scheduling and processing state for a destination.
- **PublishAttempt:** An individual attempt to publish a destination post.
- **PublishingHistory:** Confirmed outcomes and external platform references.
- **Notification:** User-facing events such as success, failure or authorization expiry.

A single post may have several PostTarget records. Each target has its own content variation, schedule and publishing outcome. This avoids treating a multi-platform post as one indivisible publishing operation.

Exact fields, relationships, indexes and constraints will be specified in a separate database schema document before implementation.

## 7. Publishing lifecycle

A destination post follows this general lifecycle:

1. The user creates content manually or generates it with AI.
2. The user reviews and edits the content.
3. The user selects one or more connected destination accounts.
4. PostPilot validates each destination's content and capabilities.
5. The user selects a publishing time for each destination.
6. The backend stores the schedule and creates durable jobs.
7. The background worker claims a due job.
8. The publishing service invokes the correct platform adapter.
9. The result is recorded for that destination.
10. The dashboard and history reflect the resulting state.

Suggested destination states: Draft, Scheduled, Queued, Publishing, Published and Failed. Cancellation and retry behavior will be defined explicitly in the scheduling design.

## 8. Background processing and reliability

The background worker must not depend on the frontend remaining open. PostgreSQL-backed jobs provide durable scheduling without requiring a separate Redis deployment in the initial architecture.

Reliability requirements:
- Use a stable idempotency strategy so retries do not create duplicate posts where the platform API permits verification or idempotency controls.
- Track each publishing attempt separately.
- Apply bounded retries to transient failures only.
- Do not repeatedly retry permanent validation or permission failures.
- Handle expired authorization with a clear reconnection state.
- Recover or inspect jobs left incomplete after worker interruption.
- Store timestamps consistently and retain the user's intended timezone for display and scheduling input.
- Never mark a post as published unless the platform response or a supported verification process confirms success.

External platforms may not offer exactly-once publishing guarantees. The implementation must document and handle that limitation rather than promise duplicate prevention beyond what the APIs support.

## 9. Security and privacy

- Keep AI keys, OAuth secrets and platform tokens on the server.
- Encrypt sensitive authorization tokens at rest using an appropriate key-management strategy.
- Never commit secrets or production credentials to Git.
- Validate and authorize every request that accesses user-owned resources.
- Use secure session handling and appropriate CSRF protections where applicable.
- Validate OAuth state and callback parameters.
- Request only the permissions required for supported features.
- Avoid logging access tokens, passwords or sensitive user content unnecessarily.
- Provide account disconnection and token revocation handling where supported.

## 10. Proposed API boundaries

Initial REST resource groups:

- `/api/auth` — registration, sign-in and session management.
- `/api/users` — user profile and preferences.
- `/api/social-accounts` — connected accounts and connection status.
- `/api/social-accounts/:id/connect` — initiate authorization for a supported provider.
- `/api/ai/generate` — generate content or platform variations.
- `/api/posts` — create and manage posts.
- `/api/posts/:id/targets` — manage destination-specific variations.
- `/api/schedules` — create, update and cancel schedules.
- `/api/calendar` — retrieve calendar data for a date range.
- `/api/publishing-history` — retrieve publishing outcomes.
- `/api/dashboard` — retrieve dashboard summaries.

These are proposed API boundaries, not implemented endpoints. Request and response contracts will be defined before coding.

## 11. Deployment topology

The initial deployment is expected to use:
- A static frontend hosting service for the React application.
- A Node.js hosting service for the API and background worker.
- A managed PostgreSQL database.

The API and worker may initially run as separate processes or services while sharing the same application code and database. The production deployment must support a continuously running worker; a frontend hosting platform alone is not sufficient for durable scheduled publishing.

## 12. Implementation sequence

1. Finalize requirements and architecture.
2. Define the database schema and API contracts.
3. Establish the frontend and backend project structure.
4. Implement authentication and persistent data access.
5. Implement content management and the dashboard.
6. Integrate AI generation and platform-specific variations.
7. Implement scheduling, durable jobs and publishing history.
8. Build and verify one social platform integration end to end.
9. Add further platform adapters based on API access and permissions.
10. Test failure handling, authorization, retries and duplicate prevention.
11. Deploy and document the working system.

## 13. Decisions still requiring confirmation

- Final frontend styling approach.
- Authentication and session strategy.
- Hosting providers and deployment topology.
- AI provider and model.
- OAuth application setup and platform permissions.
- Exact database fields and retention policies.
- Initial supported content formats for each platform.

## 14. Architecture principles

- Prefer working functionality over static demonstrations.
- Keep platform-specific logic out of core content and scheduling services.
- Keep AI-provider-specific logic behind an adapter.
- Separate shared post content from destination-specific publishing state.
- Make important operations observable through logs and publishing history.
- Validate external API capabilities before exposing features in the UI.
- Build incrementally and document implemented, unavailable and planned capabilities accurately.
