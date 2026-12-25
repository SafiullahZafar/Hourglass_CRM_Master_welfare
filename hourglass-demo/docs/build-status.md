# Build status -- Hourglass Safeguarding CRM demo (Pixora Softtech)

This file is the authoritative, honest record of what's actually built and
verified, vs. what's still pending, per the increment checkpoints in the
implementation brief. Read this before continuing work in a new session.

**Do not treat anything here as "done" that doesn't have a command result
next to it.** Nothing below was claimed without actually running it in this
environment.

## Environment constraints (read first)

- No Docker and no local PostgreSQL are available in this development
  environment (`docker --version` and `psql` both fail -- checked directly).
- Per the brief's explicit fallback allowance, the database is a **clearly
  labelled local SQLite fixture adapter** (`DEMO_DB_BACKEND=sqlite-local-fixture`
  in `.env`). The Prisma schema (`apps/api/prisma/schema.prisma`) deliberately
  avoids Postgres-only or SQLite-only features so it is portable to
  `provider = "postgresql"` with a datasource swap, no model changes.
  `compose.yaml` documents the real Postgres target for when Docker is
  available. **No test in this build has been run against real PostgreSQL.**
  Anything described as "tested" below was tested against SQLite only.
- No browser automation tool (Playwright, Puppeteer, a browser MCP) was
  available in this session. All verification below was done via the real
  dev servers + `curl` (API) and `vitest`/`supertest` (API tests), plus
  reading the Vite build output. **No actual screenshots exist. Visual
  rendering, responsive layout and accessibility are NOT verified by a human
  or a browser** -- only by code review of the markup/ARIA used. Treat the UI
  as implemented-but-visually-unverified.

## Bug found and fixed during verification

Prisma resolves a relative sqlite `file:` URL against the **schema file's own
directory** (`apps/api/prisma/`), not the process `cwd`. The first draft of
`.env.example` used `DATABASE_URL="file:./prisma/dev.db"`, which actually
created `apps/api/prisma/prisma/dev.db` (double-nested) -- functionally fine
(the restart-persistence check still passed against that path) but messy and
it meant the test `globalSetup.ts` was deleting the wrong path before each
run. Fixed to `DATABASE_URL="file:./dev.db"` / `"file:./test.db"` in
`.env.example`, the live `.env` files, and `test/globalSetup.ts` /
`test/setupEnv.ts`. Re-ran `demo:setup` and `vitest run` afterwards -- both
still pass, and `apps/api/prisma/{dev.db,test.db}` now sit in the right
place.

## What's actually implemented and verified (Increment 1)

Scope completed: **Bootstrap + vertical slice** -- pages 01, 02, 03, and the
advice-only (`INTERACTION_ONLY`) path of page 04, for roles H and L (the only
roles with access to those pages per the matrix).

| Page | Route | Status |
|---|---|---|
| 01 Staff sign-in | `/login` | Done: persona buttons (7 seeded accounts) + manual email/password form + labelled demo MFA stub. |
| 02 My day | `/home` | Done for H/L (real counts from DB) and as a shared shell for other roles (widgets list empty for M/T/A/W/V in this build -- not yet wired, see Not built). |
| 03 Omnichannel inbox | `/inbox` | Done for H/L: list, claim, claim-conflict handling, release (API only, no UI button yet), duplicate (API only), inbound simulation endpoint. |
| 04 Log interaction (advice-only) | `/interactions/new` | Done: 3-step wizard, draft create/patch/submit, idempotency key, stale-version (409) handling. **LINK and CREATE dispositions are validated by the shared Zod contract but the route explicitly returns `400 NOT_YET_IMPLEMENTED`** -- not fabricated as working. |

### Commands actually run, with results

```
npm install                                   # root workspace install -- succeeded
node scripts/demo-setup.mjs                   # succeeded; builds contracts, generates
                                               # prisma client, applies migration, seeds
node scripts/demo-setup.mjs   (re-run)        # idempotent: "Database already has 8
                                               # staff rows -- skipping seed"
npx vitest run   (apps/api)                   # 2 files, 9 tests, ALL PASSED
npx tsc --noEmit -p tsconfig.json (apps/api)  # no errors
npx tsc --noEmit -p tsconfig.json (apps/web)  # no errors
npm run build   (apps/api)                    # tsc build succeeded
npm run build   (apps/web)                    # vite build succeeded (282 KB JS, gzip 83 KB)
```

Manual end-to-end smoke test (via `curl`, real running servers, real SQLite
file, not mocked):

1. Started `apps/api` (`tsx src/server.ts`) -- `GET /api/health` returned
   `{"status":"ok","dbBackend":"sqlite-local-fixture"}`.
2. Logged in as `h@demo.invalid` / `DemoPass!123` -- session + CSRF cookies set.
3. `GET /api/home` showed `newConcerns: 2` (DEMO-01 + DEMO-02 seed fixtures),
   `interactionsToday: 0`.
4. Claimed the DEMO-02 inbox item (`POST /api/inbox/:id/claim`).
5. Created a draft, then `POST /api/interaction-drafts/:id/submit` with the
   exact JSON body from the brief's "three intake paths" example
   (`disposition: INTERACTION_ONLY`) -- returned `201` with `caseId: null`.
6. `GET /api/home` afterwards: `newConcerns: 1`, `interactionsToday: 1`.
   **This matches the presenter script's expected evidence exactly:
   "Interaction count rises by one. Case count stays unchanged."**
7. Killed the API process and restarted it. `GET /api/home` after restart
   still showed `interactionsToday: 1` -- **the saved interaction survives a
   server restart**, as increment 1's checkpoint requires.
8. Started `apps/web` (`vite`) -- `GET /` returned 200, and `GET /api/health`
   through the Vite proxy (port 5173 -> 4000) returned the same healthy JSON,
   confirming the same-origin proxy works.

Both dev servers were left running after this verification:
- API: http://127.0.0.1:4000 (health: `/api/health`)
- Web: http://127.0.0.1:5173

### Files touched for Increment 1

```
hourglass-demo/package.json, .env.example, .gitignore, compose.yaml
hourglass-demo/scripts/{demo-setup,demo-reset,dev,e2e-status}.mjs
hourglass-demo/packages/contracts/{package.json,tsconfig*.json,src/index.ts}
hourglass-demo/apps/api/{package.json,tsconfig.json,vitest.config.ts}
hourglass-demo/apps/api/prisma/{schema.prisma,seed.ts,migrations/20261225153832_init/}
hourglass-demo/apps/api/src/core/{clock,errors,prisma,audit,policies,auth,requestId}.ts
hourglass-demo/apps/api/src/modules/{auth,home,inbox,interactions}/routes.ts
hourglass-demo/apps/api/src/{app.ts,server.ts}
hourglass-demo/apps/api/test/{globalSetup,setupEnv,helpers,auth.test,interactions.test}.ts
hourglass-demo/apps/web/{package.json,tsconfig.json,vite.config.ts,tailwind.config.ts,postcss.config.js,index.html}
hourglass-demo/apps/web/src/{main.tsx,App.tsx,index.css,vite-env.d.ts}
hourglass-demo/apps/web/src/app/{queryClient,AuthContext,RequireAuth}.tsx
hourglass-demo/apps/web/src/components/{AppShell,StatusNotice}.tsx
hourglass-demo/apps/web/src/features/auth/LoginPage.tsx
hourglass-demo/apps/web/src/features/home/HomePage.tsx
hourglass-demo/apps/web/src/features/inbox/InboxPage.tsx
hourglass-demo/apps/web/src/features/intake/LogInteractionPage.tsx
hourglass-demo/apps/web/src/lib/api.ts
```

## What's explicitly NOT built yet (do not claim otherwise)

- **Pages 05-24**: not implemented. No routes, no UI, no DB rows beyond the
  minimal seed shells described below.
- **People search/merge, case creation/linking (LINK/CREATE dispositions)**:
  Zod-validated but the API returns `400 NOT_YET_IMPLEMENTED`. The seed
  script pre-creates a few Person/CaseRecord rows directly via Prisma (Alex
  Reed, Jordan Reed, Taylor Reed, case `HG-2027-0001` completed, case
  `HG-2027-0002` open shell) so increment 2 has fixtures to build against --
  these are **not reachable through any API route yet**.
- **CaseworkEpisode / Assignment / Referral / Task / Outcome / NoteRevision /
  FileMetadata / ConsentEvent / TrainingBooking / Agreement / Invoice /
  CustomField / GovernanceRequest** tables: none exist in the schema yet.
  Specialist capacity (18/17 case limits), MARAC, DTT outcomes, invoicing
  (£200 example), audit UI, governance UI, admin pages -- all pending.
  Increment plan (2 through 6) follows the brief's own numbering.
- **W/V page-04 access** ("assigned episode only"): correctly denied for now
  (no capability granted in `policies.ts`) rather than faked, because
  CaseworkEpisode/Assignment don't exist yet to scope "assigned" against.
- **Playwright / browser role-journey tests**: not implemented.
  `npm run test:e2e` currently prints a status message pointing at the
  Vitest/Supertest suite instead of pretending to run a browser suite.
- **Full 161-combination role/page matrix test**: not implemented. The
  matrix data itself (`PAGE_ROLE_MATRIX`, `EXPECTED_ROLE_ROUTES` in
  `packages/contracts/src/index.ts`) is written out now as the target, ahead
  of the pages that will need it, per the brief's instruction to build the
  role contract before the screens.
- **Real PostgreSQL run**: never executed in this environment. `compose.yaml`
  and the Postgres-portable schema are ready for when Docker is available;
  re-run `npm run demo:setup` after switching `DEMO_DB_BACKEND=postgres` and
  starting `docker compose up -d`.
- **Lint**: no ESLint config set up yet for apps/api or apps/web (scripts are
  placeholders that say so rather than reporting a fake pass).
- **Screenshots / human visual check**: none taken (no browser tool in this
  session). Needs a follow-up pass with an actual browser.

## Traceability (increment 1 only)

| Capability (brief) | Route | Test | Status |
|---|---|---|---|
| Staff sign-in, persona switch | POST /api/auth/login, /demo-session, GET /me, POST /logout | `test/auth.test.ts` (4 tests) | Working |
| Demo MFA simulation | POST /api/auth/challenge(/verify) | manual only | Simulated, unverified by automated test |
| My day counts | GET /api/home | manual curl (see above) | Working for H/L |
| Inbox claim/conflict | POST /api/inbox/:id/claim | `test/interactions.test.ts` | Working |
| Inbox release/duplicate | POST /api/inbox/:id/{release,duplicate} | none yet | Working, untested |
| Advice-only interaction | POST /api/interaction-drafts(.../submit) | `test/interactions.test.ts` (3 tests) + manual curl | Working |
| LINK/CREATE interaction | same route, different `disposition` | `test/interactions.test.ts` (1 test) | Explicitly not implemented (400) |
| Idempotent resubmission | Idempotency-Key header | `test/interactions.test.ts` | Working |
| Role/page denial (M on page 04) | requirePageAccess middleware | `test/interactions.test.ts` | Working |
| CSRF protection | double-submit `hg_csrf` cookie/header | exercised indirectly by every mutating test | Working |
| All other tender capabilities (pages 05-24) | -- | -- | Proposed / not yet built |

## Demo login (local only)

All seven seeded accounts share the fictional password `DemoPass!123`
(documented here deliberately -- this is a local demo fixture, not a secret).
Use the persona buttons on `/login` instead of typing it where possible.

| Email | Role |
|---|---|
| h@demo.invalid | Helpline adviser |
| w@demo.invalid | Frontline services officer |
| v@demo.invalid / v2@demo.invalid | Specialist IDVA (two, for the future capacity test) |
| l@demo.invalid | Frontline/safeguarding lead |
| m@demo.invalid | Reporting manager |
| t@demo.invalid | Training and finance coordinator |
| a@demo.invalid | System administrator |

## Next incomplete step

Start Increment 2 ("People and case history", pages 05-08 and the
LINK/CREATE branches of 04): add Party/Person search API, case creation
transaction, and wire W/V's assigned-episode scoping once a minimal
CaseworkEpisode/Assignment model exists. Re-read this file and
`Hourglass_CRM_Full_Role_Based_Prompt.txt` before continuing.
