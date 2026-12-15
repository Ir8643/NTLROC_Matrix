# NTLROC Matrix

A web app for tracking NTLROC's VRS interoperability and IP CTS test calls, replacing the Google Sheets matrices.

Planned stack: React + MUI client, Express API (routes, services, data access), PostgreSQL for data and the audit trail, Redis for sessions and the live "who's testing what" board. Built test-first with Jest.

## Status

- [x] Step 1: data model and spreadsheet import
- [x] Step 2: scaffold the API and client tiers
- [ ] Step 3: features (new matrix, assignments and results, live board, versions, people, audit history)
- [ ] Step 4: demo-ready prototype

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

## Getting started

Requires Node 22 and either Docker or local PostgreSQL 16 and Redis 7.

```sh
docker compose up -d          # Postgres and Redis
cp .env.example .env          # then export the variables, or set them in your shell
npm install
npm run migrate
npm test

npm run dev                   # API on :4000, client on http://localhost:5173
```

## Layout

```
server/   Express API
  src/routes/        HTTP layer: parse the request, call a service, send JSON
  src/services/      Rules: validation, permissions, shaping results
  src/repositories/  SQL only
  src/import/        Spreadsheet importer
  db/migrations/     Schema, applied in name order by `npm run migrate`
  tests/             unit/ (no database), integration/ and api/ (real Postgres and Redis)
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
