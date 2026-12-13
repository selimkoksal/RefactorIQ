# RefactorIQ — Project Status

Single source of truth for where the project stands. Updated at the end of every phase. A new session should read this file, then `CLAUDE.md`, then `docs/IMPLEMENTATION_PLAN.md`.

**Last updated:** 2026-12-13 · **Current phase:** 0.1 Persistent context (in progress) · **Deadline:** presentation in ~2 days

## Phase overview

| Phase | Scope | State |
|---|---|---|
| 0.1 | Git repo, `.gitignore`, `CLAUDE.md`, `docs/`, `PROJECT_STATUS.md` | In progress |
| 0.2 | .NET 10 SDK, solution skeleton + version pins, PostgreSQL cluster + roles, three spikes (Roslyn, EF migration, Vite + Monaco) | Not started |
| 1 | Analysis engine: contracts, context, validator, RF001–RF007, safety verifier, fixed-point engine, resource limits, samples, unit tests | Not started |
| 2 | Vertical slice: entities, migration, repositories + UoW + concurrency, Business services, WebApi | Not started |
| 3 | Frontend (foundation, pages, i18n) + integration and architecture tests | Not started |
| 4 | Playwright E2E, Start/Stop/Test/Reset scripts, first full evidence run | Not started |
| 5 | Independent review by seven specialised reviewers, verified fixes, re-test | Not started |
| 6 | README, Turkish documentation, diagrams, Q&A, demo script, PowerPoint, final report | Not started |

## Completed tasks

- Environment inspected (read-only) and plan approved by the user (revision 2).
- Repository initialised on branch `main`; base folders created.
- `CLAUDE.md`, `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`, `.gitignore` written.

## Remaining tasks

Everything from phase 0.2 onward (see the table above and `docs/IMPLEMENTATION_PLAN.md` §10).

## Architectural decisions

Recorded in `docs/ARCHITECTURE.md` §3 (D1–D17). Headlines: classic N-tier; entities in Common; separate `RefactorIQ.Languages.CSharp` project as the only Roslyn-aware assembly; refactoring always recomputed from immutable original code; optimistic concurrency on analyses; dedicated PostgreSQL cluster on port 5433 with separate migrator/app/test roles; bilingual UI with a language-neutral backend.

## Environment facts (verified 2026-12-13)

| Item | State |
|---|---|
| OS / shell | Windows 11, PowerShell 5.1, no admin rights in the session |
| .NET SDK | 9.0.321 present; **10.0.405 LTS installation in progress** (winget, needs one UAC approval) |
| Node / npm | 22.19.0 / 10.9.3 |
| PostgreSQL | 18.4 binaries in `C:\Program Files\PostgreSQL\18\bin` (not on PATH, no service). **`C:\pgdata\18` (port 5432) is the user's unrelated cluster — never touch it.** |
| RefactorIQ cluster | Not created yet (target: `%LOCALAPPDATA%\RefactorIQ\pgdata`, port 5433) |
| pgAdmin 4 | `C:\Program Files\PostgreSQL\18\pgAdmin 4\runtime\pgAdmin4.exe` |
| Browsers / Office | Chrome, Edge, PowerPoint installed |

Resolved package versions will be recorded here after the first successful restore.

## Known issues

None yet.

## Technical risks

| Risk | Mitigation |
|---|---|
| Version pins (SDK 10, Roslyn 5.0.x, Swashbuckle 10, Vite 8 + Monaco workers) may not resolve or combine as expected | Verified by real restore/build spikes in phase 0.2 before feature work |
| A rewrite corrupts code or formatting | Round-trip check, per-step semantic comparison and compile validation, golden tests, self-hosting corpus test |
| Turkish machine culture (`tr-TR`) changes string behaviour | Invariant APIs everywhere; determinism test under `tr-TR` |
| Two-day deadline versus scope (docs, deck, E2E) | Main flow first; documented cut list in the plan §10 |
| Parallel agents editing the same files | File-ownership split; only the main session edits `.csproj`, `package.json`, `Program.cs` |

## Actual test results

No tests exist yet. Nothing has been run.

## Next steps

1. Commit phase 0.1.
2. Confirm the .NET 10 SDK installation; create the solution skeleton with central version pins; verify every package restores.
3. Write `Scripts/Setup.ps1`, create the PostgreSQL cluster, roles and databases.
4. Run the three spikes, then start phase 1 (analysis engine).
