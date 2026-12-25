# Hourglass Safeguarding CRM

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

## Try the demo

Open http://localhost:3300/demo, or press the demo button at the bottom of the login page. No account is needed.

- Each browser gets its own workspace with made-up sample data.
- The role menu switches between the owner and each of the seven roles.
- A demo is deleted after 24 hours.
- `DEMO_LIMIT_PER_IP` in `.env` sets how many demos one address can create.

## Pages

| Area | Pages |
|---|---|
| Daily work | My day, Inbox, Interactions, People, Cases, Risk assessment, Referrals, Tasks |
| Services | Directory, Training, Agreements, Invoices, Activities |
| Management | Workload, Reports |
| Admin | Users and roles, Forms, Connections, Audit log, Governance |
| Super admin | Dashboard, Businesses, Accounts, Demos, Activity log, and every page above for any business or demo (view only) |

Each role sees only the pages it has permission for. The server checks this on every request. A person
cannot give a role that holds permissions they do not have themselves.

The super admin presses **Open** beside a business or demo, then uses **Viewing as** to see it as the owner or any
role. Nothing can be changed while viewing, and each opening is written to that business's activity log.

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
| 2. Roles and permissions | Done |
| 3. Super admin panel and logs | Done |
| 4. Business branding | Name only. Logo upload is not built |
| 5. Demo mode | Done |
| 6. Security check and tests | Automated tests done. No outside security review |
| Hourglass pages | Built, with the gaps below |

Not built yet: business logo upload, case file attachments, merging duplicate people, teams, saved reports,
the Odoo import wizard, draft autosave and corrections to saved notes.

The connections to other systems are for practice only and send nothing. The risk indicators and outcome
questions are samples: Hourglass must approve its own before using this with real people.

`hourglass-demo/` is the earlier prototype. This app does not use it.
