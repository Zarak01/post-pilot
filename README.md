# PostPilot

**AI-Powered Social Media Automation Platform**

PostPilot is a multi-platform content workspace designed to help users create and organize social media posts, prepare platform variants, record publishing schedules, and ultimately publish through authorized social accounts using official APIs.

> **Project status — 9 December 2026:** PostPilot is an active development project. The current repository contains working authentication and content-management foundations, social-account management screens/API foundations, schedule-recording endpoints/UI, and initial publishing-history/notification screens and APIs. The latest frontend production build has passed in the development workspace. Several workflows still need end-to-end verification. Real social OAuth, AI generation, automated background publishing, and production deployment are not yet operational. See the milestone checklist below for exact status.

## What is implemented

- **Authentication foundation:** registration, login, logout, current-session lookup, profile updates, and password-reset flow endpoints/UI. Password-reset email delivery depends on external email-provider configuration and has not been end-to-end verified.
- **Content workspace:** create, edit, list, and delete user-owned posts; store platform variants in PostgreSQL; search/filter drafts; and show an approximate text preview. Draft persistence has been manually tested.
- **Social-account management foundation:** account listing and disconnect API/UI, with LinkedIn, Instagram, Facebook, and X represented in the interface. OAuth authorization is not implemented/configured; the UI does not pretend an account is connected.
- **Schedule recording:** authenticated endpoints to save or cancel a future schedule, timezone validation, calendar/editor UI, and activity/notification records. This records schedule metadata only; it does not trigger automatic publishing. The schedule editor control still needs confirmation in the browser.
- **History and notifications foundation:** authenticated endpoints and a frontend page for publishing targets, attempts, notifications, and read status. These flows still need API/database and browser verification; no real publishing attempts exist until platform publishing is implemented.

## Milestone status

| Milestone | Current state | Remaining work |
|---|---|---|
| 1. Account management | Partially implemented; database migrations were applied and API was run in the development workspace. | End-to-end test registration, profile update, password reset and configured email delivery. |
| 2. Social accounts | Management UI and user-scoped API foundation implemented; initial UI/build check passed. | Implement and verify official OAuth, secure token storage, refresh/revocation and real account connection. |
| 3. Content creation | Draft CRUD and PostgreSQL persistence manually tested; platform selection and approximate preview implemented. | Add configured AI generation and stronger platform-specific content validation/previews; expand automated tests. |
| 4. Scheduling | Schedule/unschedule API and editor/calendar UI implemented in source. | Confirm editor control in browser; implement Redis/BullMQ worker, due-job processing, cancellation safety, retries and actual publishing. |
| 5. Publishing history & notifications | Initial API routes and frontend screen implemented; latest frontend build passed. | Verify endpoints against the database, test read/unread actions and history rendering, and connect real publishing outcomes. |
| 6. QA & deployment | Not complete. | Automated and manual QA, security/accessibility checks, production services/configuration, deployment and live URL verification. |

**Important distinction:** a schedule saved in PostPilot is not a published post. The worker entry point is still a placeholder, and official social-platform publishing adapters are not active. No successful live publication is claimed.

## Technology

- React and Vite frontend
- Node.js and Express API
- PostgreSQL database
- Prisma ORM and migrations
- BullMQ and Redis planned for background scheduling (worker processing not implemented)
- Official social-platform APIs planned for integrations

The frontend, API and worker are intended to run as separate components. PostgreSQL remains the source of truth for posts, schedules and publishing outcomes; a queue will transport background work once implemented.

## Supported platform targets

The interface currently lists:

- LinkedIn
- Instagram
- Facebook
- X

These are target integrations, not claims of live connectivity. Each integration requires the platform's official developer application, eligible account, approved permissions/scopes, callback configuration and secure server-side token handling. Implementation and verification will be performed per platform.

## Repository structure

```text
post-pilot/
├── apps/
│   ├── web/          # React + Vite frontend
│   ├── api/          # Express REST API
│   └── worker/       # Background worker placeholder
├── packages/
│   └── shared/       # Shared application constants/utilities
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT.md
│   └── SYSTEM_ARCHITECTURE.md
├── .env.example
└── package.json
```

## Local development setup

### Prerequisites

- Node.js 22 or later
- npm 10 or later
- PostgreSQL
- Git

Redis is not required for the current API/frontend foundation, because the background worker does not yet process jobs. It will be required when BullMQ publishing is implemented.

### Install and configure

1. Clone the repository and enter the project directory:

   ```bash
   git clone https://github.com/Zarak01/post-pilot.git
   cd post-pilot
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a private root-level environment file from the template:

   ```bash
   cp .env.example .env
   ```

4. Configure at least `DATABASE_URL` for a reachable PostgreSQL database. Keep real values in `.env`; never commit or share them.

5. Generate Prisma Client and apply the checked-in migrations:

   ```bash
   npm run db:generate
   npm run db:migrate:deploy
   ```

### Run the applications

Start the API and frontend in separate terminals:

```bash
npm run dev:api
```

```bash
npm run dev:web
```

The Vite development server uses the API proxy configured in the web workspace. The API listens on port 4000 by default and the frontend on port 5173 by default. If using the root `npm run dev` command, it starts the web and API workspaces together.

### Build the frontend

```bash
npm run build --workspace=apps/web
```

The frontend production build passed in the development workspace on 9 December 2026 after the latest source correction. This is not a claim that deployment or every runtime workflow has been verified.

## Environment variables

See [`.env.example`](.env.example) for the complete safe template. Important variables include:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` | API port (defaults to 4000) |
| `WEB_URL` | Trusted frontend origin |
| `REDIS_URL` | Redis connection for the future BullMQ worker |
| `RESEND_API_KEY`, `EMAIL_FROM` | Password-reset email delivery |
| OAuth client IDs/secrets and redirect URIs | Future official platform authorization |
| AI provider/model/key variables | Future AI content generation |

Only configure provider credentials in a private environment or deployment secrets manager. Never put secrets in frontend code, commits, screenshots or issue reports.

## Verification notes

Verification is tracked conservatively:

- **Observed:** frontend production build passed after the latest frontend source correction.
- **Manually tested:** creating and saving a draft, then reopening it and confirming its content persisted.
- **Previously observed in the development workspace:** API process listening on port 4000, database connection/migration commands, and the social-account screen listing all four target platforms.
- **Not yet verified end to end:** password-reset email delivery; real OAuth connection/disconnection; scheduling through the browser; publishing-history and notification API/UI interactions; automated publishing; production deployment.

No automated test suite is claimed as passing unless its results are recorded separately.

## Documentation

- [Development guide](docs/DEVELOPMENT.md) — environment setup, commands, testing and deployment workflow.
- [Architecture](docs/ARCHITECTURE.md) — system components, data model, publishing lifecycle, security and deployment topology.
- [Earlier architecture proposal](docs/SYSTEM_ARCHITECTURE.md) — retained as a historical proposal; use `ARCHITECTURE.md` for current design direction.

## Current limitations

- AI content generation is not yet connected to a provider.
- Social account OAuth and real platform publishing are not active.
- The worker does not process scheduled jobs; Redis/BullMQ integration remains to be implemented.
- Saved schedules are records only and will not publish automatically.
- Publishing history and notifications require further integration testing.
- Production hosting and the public deployment URL have not yet been configured.

## Development approach

Features are implemented incrementally and documented as they are built. Code presence, a successful build, a manual test, a live integration and a production deployment are separate verification levels. PostPilot will only report a capability as operational after the relevant workflow has been tested with its required services and credentials.
