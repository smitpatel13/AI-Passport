# Deployment

Phase 1 provides a local-first scaffold. Production deployment is intentionally minimal until the application surface and persistence model are implemented.

## Build

```sh
pnpm install
pnpm build
```

## Runtime Services

The app expects PostgreSQL and Redis:

- `DATABASE_URL`
- `REDIS_URL`
- `NEXT_PUBLIC_APP_URL`

Use `.env.example` as the baseline for required configuration.

## Web App

The web app lives in `apps/web` and builds with Next.js:

```sh
pnpm --filter @ai-passport/web build
```

## Worker

The worker entrypoint lives in `apps/worker/src/index.ts`. Production worker packaging will be finalized once background jobs are implemented.

