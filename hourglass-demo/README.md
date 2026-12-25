# Safeguarding CRM -- Pixora Softtech Demonstration

Fictional-data demonstration of a safeguarding CRM for Hourglass (Safer
Ageing). **No real service users, no real records, no live integrations.**

**Read [docs/build-status.md](docs/build-status.md) first.** It is the
honest record of what is actually built, tested and running vs. what's
still pending -- this README only covers how to run what exists today
(Increment 1: pages 01, 02, 03, and the advice-only path of 04).

## Prerequisites

- Node.js 18+ (tested with v22.23.2).
- No Docker or PostgreSQL required for this build -- it runs on a local
  SQLite fixture file (see "Database backend" below).

## Install and run

```bash
cd hourglass-demo
npm install
npm run demo:setup   # creates .env, builds shared contracts, migrates + seeds
npm run dev          # starts api (127.0.0.1:4000) and web (127.0.0.1:5173)
```

Open http://127.0.0.1:5173 and sign in with one of the seven demo persona
buttons (or use email/password manually -- all seeded accounts use the
password `DemoPass!123`, see the table in docs/build-status.md).

## First action to try

1. Sign in as **Hana Demo (H)**.
2. Open **Omnichannel inbox**, claim the "training materials" item.
3. Click **Log interaction**, fill in step 1 and 2, save as advice-only.
4. Back on **My day**, "Interactions logged today" increases by one and no
   case is created -- this is DEMO-02 from the presenter script.

## Scripts

| Command | What it does |
|---|---|
| `npm run demo:setup` | Idempotent: prepares `.env`, builds `packages/contracts`, generates the Prisma client, applies migrations, seeds an empty database only. |
| `npm run dev` | Builds contracts, then starts api + web together. |
| `npm run demo:reset -- --confirm` | Rebuilds *only* synthetic demo data. Refuses to run without `--confirm`, without `DEMO_MODE=true`, or against a non-local `DATABASE_URL`. |
| `npm run typecheck` | `tsc --noEmit` across all workspaces. |
| `npm run build` | Production build of contracts, api, then web. |
| `npm test` (from `apps/api`: `npm run test`) | Vitest + Supertest against a disposable SQLite test database, separate from the demo one. |
| `npm run test:e2e` | Currently prints where the real coverage lives (Playwright suite not built yet -- see docs/build-status.md). |

## Database backend

This environment has no Docker and no local PostgreSQL. Per the brief's own
fallback rule, `.env` sets `DEMO_DB_BACKEND=sqlite-local-fixture` and
`DATABASE_URL="file:./prisma/dev.db"`. The Prisma schema
(`apps/api/prisma/schema.prisma`) avoids Postgres-only/SQLite-only features
so it is portable to Postgres with a datasource change only.

To run against real PostgreSQL once Docker is available:

```bash
docker compose up -d                 # starts Postgres on 127.0.0.1:55432
# in .env: set DEMO_DB_BACKEND=postgres and uncomment/point DATABASE_URL
#          at postgresql://hourglass_demo:hourglass_demo@127.0.0.1:55432/hourglass_demo
npm run demo:setup
```

This has **not** been exercised in this environment -- see
docs/build-status.md for exactly what was and wasn't tested.

## Known limitations (increment 1)

- Only pages 01, 02, 03 and the advice-only path of 04 work end-to-end.
  Everything else in the 24-page spec is not yet built.
- Linking an interaction to an existing case, or creating a new case, is
  validated but returns `400 NOT_YET_IMPLEMENTED` -- it is not silently
  faked.
- No browser automation tool was available while building this, so there is
  no screenshot evidence and no automated accessibility check yet, only
  code-level ARIA/landmark/label choices. Treat the UI as visually
  unverified until someone opens it in a real browser.
- No ESLint config yet for apps/api or apps/web.

See docs/build-status.md for the full list and the traceability table.
