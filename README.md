# Safeguarding CRM

Next.js, TypeScript, PostgreSQL, Prisma, Tailwind and Zod.

## Run it

You need Node.js 22 and PostgreSQL 16 installed.

```bash
npm install
npm run setup
npm run dev
```

Open http://localhost:3300.

`npm run setup` creates `.env` with random passwords and a private database in `.local-db/` (port 5433,
this computer only). It does not touch any other PostgreSQL server. It is safe to run again.

## Sign in

The accounts are in `.env`. Never commit or share that file.

| Account | Settings in `.env` | Opens |
|---|---|---|
| Super admin | `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | `SUPER_ADMIN_REDIRECT` |
| Hourglass owner | `HOURGLASS_OWNER_EMAIL`, `HOURGLASS_OWNER_TEMP_PASSWORD` | Change password, then My day |

To change the super admin email or password, edit `.env` and run `npm run setup:admin`.

## Commands

| Command | Purpose |
|---|---|
| `npm test` | Database, login and data separation tests |
| `npm run test:e2e` | Builds the app and tests it in a browser (first run `npx playwright install chromium`) |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run db:start`, `npm run db:stop` | Start or stop the private database |

Tests use a separate database, `hourglass_test`, which is wiped on every run.

## Putting it on a server

- Set `LOCAL_DB="false"` and use a managed PostgreSQL. Give the `hourglass_app` role a password.
- Use HTTPS. The login cookie is not sent over plain HTTP, except on localhost.
- Put the app behind a reverse proxy and set `TRUSTED_PROXY_HOPS`, or logs and IP limits cannot see real addresses.
- Give the running app `DATABASE_URL` only, not `DATABASE_MIGRATION_URL`.

## Progress

| Phase | Status |
|---|---|
| 1. Setup, database, login | Done |
| 2. Roles and permissions | Next |
| 3. Super admin panel and logs | Not started (a read-only business list exists) |
| 4. Business branding | Not started |
| 5. Demo mode | Not started |
| 6. Security check and tests | Not started |
| Hourglass pages 02-24 | Not started in this app |

`hourglass-demo/` is the earlier prototype. This app does not use it.
