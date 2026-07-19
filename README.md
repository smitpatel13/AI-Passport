# AI Passport

AI Passport is a pnpm monorepo scaffold for the web app, worker, shared domain packages, and local infrastructure.

## Prerequisites

- Node.js 20 or newer
- pnpm 10 or newer
- Docker, for local PostgreSQL and Redis

## Setup

```sh
pnpm install
cp .env.example .env
docker compose up -d
pnpm dev
```

## Workspace

- `apps/web` - Next.js app
- `apps/worker` - worker entrypoint
- `packages/config` - shared environment validation
- `packages/core` - shared domain utilities
- `packages/db` - database package scaffold and DB script entrypoints
- `packages/connectors` - mock and Google Workspace connector implementations
- `docs` - project documentation
- `scripts` - local automation scripts

Google Workspace connector setup is documented in `docs/google-workspace-connector.md`.

## Scripts

```sh
pnpm dev
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm worker:dev
```

## Local Services

```sh
docker compose up -d
docker compose down
```

PostgreSQL runs on `localhost:5432`; Redis runs on `localhost:6379`.
