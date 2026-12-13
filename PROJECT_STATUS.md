# RefactorIQ — Project Status

Single source of truth for where the project stands. Updated at the end of every phase. A new session should read this file, then `CLAUDE.md`, then `docs/IMPLEMENTATION_PLAN.md`.

**Last updated:** 2026-12-13 · **Current phase:** 3 Frontend + integration/architecture tests (in progress) · **Deadline:** presentation in ~2 days

## Phase overview

| Phase | Scope | State |
|---|---|---|
| 0.1 | Git repo, `.gitignore`, `CLAUDE.md`, `docs/`, `PROJECT_STATUS.md` | Done |
| 0.2 | .NET 10 SDK, solution skeleton + version pins, PostgreSQL cluster + roles | Done |
| 1 | Analysis engine: contracts, context, validator, RF001–RF007, safety verifier, fixed-point engine, resource limits, samples, unit tests | Done |
| 2 | Vertical slice: entities, migration, repositories + UoW + concurrency, Business services, WebApi | Done |
| 3 | Frontend (foundation, pages, i18n) + integration and architecture tests | In progress |
| 4 | Playwright E2E, Start/Stop/Test/Reset scripts, first full evidence run | Not started |
| 5 | Independent review by seven specialised reviewers, verified fixes, re-test | Not started |
| 6 | README, Turkish documentation, diagrams, Q&A, demo script, PowerPoint, final report | Not started |

## Completed tasks

- **0.1** Repository on `main`, `CLAUDE.md`, `docs/`, `.gitignore`.
- **0.2** .NET SDK 10.0.405; solution with central version pins (transitive pinning on); dedicated PostgreSQL 18.4 cluster on port 5433 created by `Scripts/Setup.ps1` (scram-sha-256, localhost only, roles `refactoriq_migrator` / `refactoriq_app` / `refactoriq_test`, databases `refactoriq` / `refactoriq_test`, secrets in .NET User Secrets). Role separation verified by hand: the app role cannot run DDL, the test role cannot connect to the main database and vice versa.
- **1** `RefactorIQ.Common` contracts; `RefactorIQ.Languages.CSharp` (context factory, 7 detectors, 3 refactoring rules, safety helpers, engine with per-step validation / rollback / fixed point, validator, nesting guard, large-stack runner); 12 sample files; 234 unit tests.
- **2** `RefactorIQ.Data` (context, Fluent configurations, migration `InitialCreate`, migrator); `RefactorIQ.DataAccess` (7-method generic repository, specific repositories, unit of work translating concurrency / unique violations); `RefactorIQ.Business` (language registry, analysis runner, auth, analysis, refactoring preview/apply/undo, history, dashboard, rule catalogue, audit, demo seeder); `RefactorIQ.WebApi` (6 controllers, JWT, global exception handler, ProblemDetails with `code`, Swagger, `--migrate`, start-up schema check, SPA hosting).
- **3 (so far)** `RefactorIQ.Presentation`: all pages written; `npm run lint` and `npm run build` pass.

## Remaining tasks

- Phase 3: verify the UI against the running API in a browser; integration tests on `refactoriq_test`; architecture tests.
- Phase 4: Playwright E2E, `Start.ps1` / `Stop.ps1` / `Test.ps1` / `ResetDemoData.ps1`, evidence run.
- Phase 5: seven-reviewer review with verified fixes.
- Phase 6: README, Turkish documentation, diagrams, Q&A, demo script, PowerPoint, final report.

## Architectural decisions

Recorded in `docs/ARCHITECTURE.md` §3 (D1–D26). Added during phases 0.2–2: D18 two-layer parser stack protection, D19 Business-level analysis runner instead of a middleware limiter, D20 meaning of `Passes`, D21 single ownership check, D22 authenticated-by-default, D23 `--migrate` mode, D24 transitive security pin, D25 provider-neutral DataAccess, D26 handling of the cluster's superuser password.

## Environment facts (verified 2026-12-13)

| Item | State |
|---|---|
| OS / shell | Windows 11, PowerShell 5.1, machine culture tr-TR |
| .NET SDK | 10.0.405 (pinned in `global.json`) |
| Node / npm | 22.19.0 / 10.9.3 |
| PostgreSQL | 18.4 binaries in `C:\Program Files\PostgreSQL\18\bin`. **`C:\pgdata\18` (port 5432) is the user's unrelated cluster — never touch it.** |
| RefactorIQ cluster | `%LOCALAPPDATA%\RefactorIQ\pgdata`, port 5433, migration `20261213010107_InitialCreate` applied to `refactoriq` |
| API / UI ports | API `http://localhost:5080`, Vite dev server `http://localhost:5173` |

Resolved package versions: EF Core 10.0.16 · Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4 · Microsoft.CodeAnalysis.CSharp 5.0.0 · JwtBearer 10.0.16 · Identity.Core 10.0.16 · Swashbuckle 10.3.1 · xunit 2.9.3 · Mvc.Testing 10.0.16 · React 19.3 · TypeScript 6.0 · Vite 8 · Monaco 0.58 · Playwright 1.66. `dotnet list package --vulnerable --include-transitive`: none.

## Known issues

- A fix rejected by validation in pass 1 is evaluated (and rejected) again in pass 2 when other fixes changed the tree. Harmless: the result is the same; only the fix list shows the rejection per pass.
- Roslyn's parser cannot be cancelled inside its deep-nesting loops; the worst accepted input (nesting 500) parses in about 9 s, below the 15 s limit.

## Technical risks

| Risk | Mitigation |
|---|---|
| A rewrite corrupts code or formatting | Round-trip check, per-step semantic comparison and compile validation, regression tests for the safety matrix |
| Turkish machine culture (`tr-TR`) changes string behaviour | Invariant APIs everywhere; determinism test under `tr-TR` |
| Two-day deadline versus scope (docs, deck, E2E) | Main flow first; documented cut list in the plan §10 |
| Frontend was produced by a parallel workflow | Lint/build verified; browser verification and E2E still to do before it counts as done |

## Actual test results

| When | What | Result |
|---|---|---|
| 2026-12-13, end of phase 2 | `dotnet build` (whole solution) | 0 warnings, 0 errors |
| 2026-12-13, end of phase 2 | `dotnet test` (unit) | **234 passed, 0 failed, 0 skipped** |
| 2026-12-13, end of phase 2 | Manual smoke run against the real API + PostgreSQL (register, login, analyse, preview, apply, re-apply, undo ×2, download, history, dashboard, delete, error cases) | All 50 calls returned the expected status and `code` (after fixing one bug: dashboard rule distribution query) |
| 2026-12-13 | `npm run lint`, `npm run build` | Both passed (493 i18n keys, EN/TR in sync) |

Not run yet: integration tests, architecture tests, Playwright E2E (none exist yet).

## Next steps

1. Browser check of the UI against the API; commit the frontend.
2. Integration tests (real PostgreSQL) and architecture tests.
3. Phase 4 scripts and E2E.
