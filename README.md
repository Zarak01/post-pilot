# PostPilot

**AI-Powered Social Media Automation Platform**

PostPilot is being built as a centralized workspace for creating and adapting social media content, organizing drafts, scheduling posts and publishing to authorized social accounts through official platform APIs.

## Project status

**Current phase: Phase 1 — foundation in progress.** The repository now contains the initial React/Vite frontend shell, Express API health endpoint, worker placeholder, shared platform/status constants, Prisma schema, environment template and workspace structure. Dependencies and database commands are declared, but installation, Prisma client generation, migrations, database/Redis connectivity, builds and tests have not been verified. No live social connection, AI generation, scheduled publishing or deployment is claimed.

## Product direction

- Create content manually or generate draft suggestions with a configured AI provider.
- Adapt a shared idea into platform-specific content variations.
- Organize drafts and review destination previews.
- Connect eligible social accounts through official authorization flows.
- Schedule destination-specific posts for server-side background publishing.
- Track publishing attempts, confirmed outcomes and recoverable failures.

Initial platform targets: LinkedIn, Instagram, Facebook and X. Real integrations will be implemented and verified sequentially, subject to current API capabilities, account eligibility, credentials and platform approvals. AI-generated content remains a draft until the user explicitly reviews and schedules it.

## Architecture direction

The planned stack is React + Vite, JavaScript, Node.js + Express, PostgreSQL + Prisma, BullMQ + Redis, an AI provider adapter and official social platform adapters. The web client, API and background worker have separate responsibilities. See the architecture document for system boundaries and data flow.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — current implementation direction, components, data model, publishing lifecycle, security and deployment topology.
- [Development guide](docs/DEVELOPMENT.md) — current workspace prerequisites, environment configuration, setup workflow, testing strategy and phase checklist.
- [Earlier system architecture proposal](docs/SYSTEM_ARCHITECTURE.md) — retained as a historical proposal; consult `ARCHITECTURE.md` for current decisions.

## Development status and contributions

Implementation should proceed incrementally, preserving existing repository work and documenting actual verification. Do not commit secrets. Do not represent mock data, queued jobs or unconfigured integrations as successful live publishing. Development commands are documented against the current root package scripts; their execution and runtime behavior remain unverified.
