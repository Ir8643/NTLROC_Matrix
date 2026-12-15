# NTLROC Matrix

A web app for tracking NTLROC's VRS interoperability and IP CTS test calls, replacing the Google Sheets matrices.

Planned stack: React + MUI client, Express API split into a service layer, business layer and data access layer, PostgreSQL for data and the audit trail, Redis for sessions and the live "who's testing what" board. Built test-first with Jest.

## Status

- [x] Step 1: data model and spreadsheet import
- [x] Step 2: scaffold the API and client tiers
- [x] Step 3: features (new matrix, assignments and results, live board, versions, people, audit history)
- [x] Step 4: demo-ready prototype

## What it does

- **Cycles**: one card per test period with progress (done, failed, left).
- **New matrix**: pick endpoints and P2P/VM; every caller/callee pair is generated. Copying from the last cycle keeps its out-of-scope pairs and app versions, so a new period takes a minute instead of rebuilding a sheet.
- **Scenarios**: filter by untested, passed, failed, out of scope or "assigned to me", search by endpoint, claim a scenario, and record a result as a P/F string (FPP = failed once, then passed twice). Pass and fail counts are computed for you, and every attempt is kept.
- **Versions**: current app or firmware version per endpoint for the cycle, with the previous value and who changed it.
- **Activity**: who is testing what right now (the ▶ button on a scenario), today's counts and recent results. Updates live over server-sent events backed by a Redis channel.
- **People**: admins add people, set initials (used in the VRS sheets), make admins and deactivate.
- **Audit log**: every change with who, when and the old and new values, written by a database trigger so imports and app changes are both covered.

Sign-in is "pick your name", meant for a lab PC on the team's own network. Add passwords or RIT single sign-on before putting it anywhere wider.

## Data model

| Table | What it holds |
| --- | --- |
| `users` | Team members, with full name and the initials used in the VRS sheets |
| `test_cycles` | A test period for VRS or IP CTS, e.g. `SeptDec2026` |
| `providers`, `endpoints` | VRS clients: provider + product + OS + browser, e.g. `Purple (CloudVP / Windows / Chrome)` |
| `endpoint_versions` | App or firmware version of an endpoint during a cycle, with history |
| `vrs_scenarios` | One caller/callee pair to test in a cycle (`P2P` or `VM`), its scope and assignee |
| `vrs_results` | A tester's attempt: date, P/F call string, final disposition, notes. Pass and fail counts are computed by the database |
| `ipcts_services`, `ipcts_test_calls`, `ipcts_call_owners` | IP CTS test calls with owners, reviewer, service, CA ID and good/bad status |
| `audit_log` | Every insert, update and delete on the tables above, with who made it and the old and new values |

The audit trail is written by a database trigger, so nothing can change a tracked row without leaving a record. The API sets the acting user per transaction (`withTransaction(pool, userId, fn)`).

## Run it in Docker

The quickest way to poke around. Needs only Docker.

```sh
docker compose up -d --build
```

Open http://localhost:8080 and pick a name to sign in (Enzo R is the admin). On start the app container applies migrations and, because `SEED_DEMO` is `true` in `docker-compose.yml`, loads made-up demo data: four people, a VRS cycle (60 scenarios, 36 tested) and an IP CTS cycle (18 calls). Seeding again changes nothing.

To load a real sheet instead, put the `.xlsx` export in `data/` and run the importer inside the container:

```sh
docker compose exec app node server/scripts/import.js vrs --cycle SeptDec2026 --file data/RIT_LongFormTable_SeptDec_Matrix_09142026.xlsx
```

`docker compose down` stops everything and keeps the data; `docker compose down -v` also wipes the database.

## Getting started (development)

Requires Node 22 and either Docker or local PostgreSQL 16 and Redis 7.

```sh
docker compose up -d          # Postgres and Redis
cp .env.example .env          # then export the variables, or set them in your shell
npm install
npm run migrate
npm test

npm run add-user -- "Your Name" --initials AB --admin   # first admin
npm run dev                   # API on :4000, client on http://localhost:5173
```

### Try it with real data

1. In Drive, open `RIT_LongFormTable_SeptDec_Matrix_09142026`, then File > Download > Microsoft Excel (.xlsx). Put it in `data/` (git ignores that folder).
2. `npm run import -- vrs --cycle SeptDec2026 --file data/RIT_LongFormTable_SeptDec_Matrix_09142026.xlsx`
3. Optionally the same for an IP CTS sheet: `npm run import -- ipcts --cycle "Dec 2026" --file data/RIT_NTID_Dec14_Complete.xlsx`
4. `npm run dev`, open http://localhost:5173, pick your name, and on Cycles choose **New cycle**, select all endpoints and copy from SeptDec2026.

## Layout

```
server/   Express API, in three layers. Each layer only calls the one below it.
  src/service/       Service layer (HTTP): routes and middleware. Reads the request, calls the
                     business layer, maps its errors to status codes, sends JSON. No SQL, Redis or rules.
  src/business/      Business layer: validation, permissions (who may do what), workflows such as
                     generating a new matrix, and domain rules (endpoint labels, P/F call strings).
                     Knows nothing about HTTP, SQL or Redis; it is handed the data access layer.
  src/dal/           Data access layer: Postgres repositories (SQL only), Redis stores for
                     sessions and live activity, transactions, and DB error translation.
  src/common/        Error types shared by all layers (validation, not_found, conflict, ...)
  src/app.js         Wires them together: dal -> business -> service
  src/import/        Spreadsheet reader; hands parsed rows to the business layer's import manager
  db/migrations/     Schema, applied in name order by `npm run migrate`
  tests/             unit/ (no database; layers.test.js fails if a layer reaches past the one below), integration/ and api/ (real Postgres and Redis)
client/   React + MUI (Vite), tests with Vitest and React Testing Library
```

## Importing existing sheets

Download a sheet from Drive as `.xlsx` (File > Download > Microsoft Excel) and import it. Re-importing a newer export only adds what changed.

```sh
# VRS long-form table: reads the "P2P ..." and "VM ..." sheets
npm run import -- vrs --cycle SeptDec2026 --file ~/Downloads/RIT_LongFormTable_SeptDec_Matrix.xlsx

# A single sheet exported as .csv needs its kind
npm run import -- vrs --cycle SeptDec2026 --kind P2P --file ~/Downloads/P2P.csv

# IP CTS: reads every sheet with a "Test Call #" column
npm run import -- ipcts --cycle "Dec 2026" --file ~/Downloads/RIT_NTID_Dec14_Complete.xlsx
```

People are matched by name or initials. The VRS sheets use initials (`TE`) and the IP CTS sheets use first names (`Tony`), so fill in each person's full name on their user record to link the two.

Real exports are not committed: keep them in `data/`, which git ignores.

## Not done yet

- Entering IP CTS test calls in the app (they import and count toward progress, but there is no entry screen yet).
- Real authentication.
- Linking a failure to the issue-reporting template.
- Exporting a cycle back to the long-form sheet layout for leadership.
