# RefactorIQ — Project Status

Single source of truth for where the project stands. Updated at the end of every phase. A new session should read this file, then `CLAUDE.md`, then `docs/IMPLEMENTATION_PLAN.md`.

**Last updated:** 2026-12-14 · **Current phase:** all phases done, plus the rule extension RF008–RF012 (12 analysis rules, 8 automatic fixes) - the project is ready for the presentation · **Deadline:** presentation in ~2 days

## Phase overview

| Phase | Scope | State |
|---|---|---|
| 0.1 | Git repo, `.gitignore`, `CLAUDE.md`, `docs/`, `PROJECT_STATUS.md` | Done |
| 0.2 | .NET 10 SDK, solution skeleton + version pins, PostgreSQL cluster + roles | Done |
| 1 | Analysis engine: contracts, context, validator, RF001–RF007, safety verifier, fixed-point engine, resource limits, samples, unit tests | Done |
| 2 | Vertical slice: entities, migration, repositories + UoW + concurrency, Business services, WebApi | Done |
| 3 | Frontend (foundation, pages, i18n) + integration and architecture tests | Done |
| 4 | Playwright E2E, Start/Stop/Test/Reset scripts, first full evidence run | Done |
| 5 | Independent review by nine specialised reviewers, each finding re-checked by a separate skeptic, verified fixes, re-test | Done |
| 6 | README, Turkish documentation, diagrams, Q&A, demo script, PowerPoint, final report | Done |
| 7 | Rule extension: RF008–RF012 with automatic fixes, `CodeEdit`, demo sample, tests, translations, documents | Done |
| 8 | Academic Software Requirements Specification (English) in `Documentation/SRS/`, generated from the real code, database catalogue and evidence | Done |

## Completed tasks

- **0.1** Repository on `main`, `CLAUDE.md`, `docs/`, `.gitignore`.
- **0.2** .NET SDK 10.0.405; solution with central version pins (transitive pinning on); dedicated PostgreSQL 18.4 cluster on port 5433 created by `Scripts/Setup.ps1` (scram-sha-256, localhost only, roles `refactoriq_migrator` / `refactoriq_app` / `refactoriq_test`, databases `refactoriq` / `refactoriq_test`, secrets in .NET User Secrets). Role separation verified by hand: the app role cannot run DDL, the test role cannot connect to the main database and vice versa.
- **1** `RefactorIQ.Common` contracts; `RefactorIQ.Languages.CSharp` (context factory, 7 detectors, 3 refactoring rules, safety helpers, engine with per-step validation / rollback / fixed point, validator, nesting guard, large-stack runner); 12 sample files; 234 unit tests.
- **2** `RefactorIQ.Data` (context, Fluent configurations, migration `InitialCreate`, migrator); `RefactorIQ.DataAccess` (7-method generic repository, specific repositories, unit of work translating concurrency / unique violations); `RefactorIQ.Business` (language registry, analysis runner, auth, analysis, refactoring preview/apply/undo, history, dashboard, rule catalogue, audit, demo seeder); `RefactorIQ.WebApi` (6 controllers, JWT, global exception handler, ProblemDetails with `code`, Swagger, `--migrate`, start-up schema check, SPA hosting).
- **3** `RefactorIQ.Presentation` (all pages, EN/TR, Monaco bundled locally) verified in a browser against the real API (register, analyse, preview, apply, re-apply, undo, language switch; no console errors). Integration tests on real PostgreSQL (schema, constraints, repositories, unit of work, role privileges, auth/JWT, analysis, refactoring, ownership, concurrency, audit, platform) and architecture tests (assembly references, controllers, DTOs, source rules, fake language provider end to end, new rule by registration, DI lifetimes).

- **4** `Scripts/Start.ps1` (presentation mode: one process on port 5080 serving the built UI; `-Dev`: API + Vite), `Stop.ps1` (only processes recorded with pid + start time, and our own cluster), `Test.ps1` (build, three test categories, lint, frontend build, secret scan, E2E; real counts into `Evidence/<timestamp>/summary.txt`), `ResetDemoData.ps1` (demo accounts' rows only, database-name guard, confirmation), `Start.cmd` / `Stop.cmd`. Playwright E2E: 18 tests covering the 13 required scenarios, run in Chrome against a separate API instance (port 5081) on the test database. Every audited event is now also written to the application log (identifiers only).

- **5** Independent review: nine reviewers (architecture, Roslyn safety, Roslyn engine, security, database, frontend, tests, academic requirements, scripts) worked read-only; a separate skeptic per area tried to refute every finding. Result: 58 findings - 38 confirmed to fix, 16 to document as limits, 3 ignored, 1 refuted. All 38 were fixed with minimal changes and covered by tests:
  - *Refactoring safety:* the `[CallerArgumentExpression]` guard now walks the operation tree (parenthesised arguments, extension receivers, indexers were bypassing it); the expression-tree guard also recognises `LambdaExpression`; RF007 measures top-level statements.
  - *Untrusted input:* source with a NUL character is refused (400), display texts are cut to their column size, absurd page numbers no longer overflow, login names with control characters are refused. Each of these used to end in HTTP 500.
  - *Requirements / layering:* audit events `AnalysisStarted` and `RefactoringRequested` are written; `ITokenService` takes a `UserDto` (the entity stays in Business); `IOwnedAnalysisReader` interface; security headers also on error responses; dead members removed.
  - *Frontend:* sign-out no longer keeps the previous user's return address; a read-only editor cannot overwrite a draft on Back navigation; non-UTF-8 uploads are refused; four Turkish texts corrected.
  - *Scripts:* the secret scan fails when nothing was scanned; `Start.cmd`/`Stop.cmd` keep the window open on failure; mode mix-up, stale pid record, Node version and `pg_ctl stop` exit code are checked.
  - *Tests:* the three missing cells of the RF001-RF003 safety matrix, the engine's final compilation gate, a real 500 path without internal details, corrected parser-overflow inputs, two vacuous repository assertions.

- **6** Turkish `README.md`; 22 Turkish documents in `Documentation/` (`00_START_HERE` ... `21_DELIVERY_CHECKLIST`), written from the real code and then fact-checked against the source by independent agents (41 small inaccuracies corrected; the remaining reviewer remarks were simplifications, not errors); seven Mermaid diagrams with PNG/SVG exports; `Documentation/RefactorIQ_Sunum.pptx` (17 slides + 7 backup slides, Turkish speaker notes, opened in PowerPoint and inspected slide by slide; the test numbers on the slides are read from the evidence folder by the generator); 18 screenshots re-taken from the current build; `13_TEST_REPORT.md` generated from the final evidence folder.
- **7** (2026-12-14) Five new rules, each an independent class registered with one `AddRefactoringRule<T>()` line: RF008 `UnusedLocalVariableRule`, RF009 `RedundantElseRule`, RF010 `RedundantCastRule`, RF011 `UnusedUsingDirectiveRule`, RF012 `RedundantParenthesesRule`. The engine was extended, not rewritten: `IRefactoringRule.CreateEdit` returns a `CodeEdit` (`Substitute`, `SubstituteKeeping`, `Unfold`, `Remove`), `FixableRuleBase` holds the shared detection loop and `RefactoringRuleBase` stays for one-node-to-one-node rules. Analyzer, Business, DataAccess, Data, controllers, schema and React components did not change; the rule catalogue, analyzer page, preview and dashboard pick the rules up from the API. Added: EN/TR texts for the rules and six new reason codes, `Samples/AdvancedRefactoringExample.cs` (16 findings, 13 fixed, 3 reported with a reason), five rule test classes, `RuleInteractionTests`, one Playwright scenario, `Documentation/22_ADVANCED_RULES.md`. Expectations of four existing tests changed only where a new rule legitimately acts on the old sample text (redundant parentheses now removed; rule and sample counts); no check was weakened.

- **8** (2026-12-14) `Documentation/SRS/RefactorIQ_SRS.docx`, `.pdf` and `.md`: 15 sections and 4 appendices, 69 functional and 35 non-functional requirements, 18 use cases, 22 diagrams (`Diagrams/`, Mermaid sources + one generated use case diagram), 30 screenshots of the running application (`Screenshots/`, taken by `RefactorIQ.Presentation/e2e/screenshots/srs.shots.ts` against the test database), 69 captioned tables, a traceability matrix checked by the generator (`Sources/consistency-report.txt`: 94 Verified, 2 Partially Verified, 8 Manually Verified, 0 Not Verified). Word reports 176 pages, 0 field errors; the PDF has 176 pages. Produced by `Scripts/GenerateSrs.ps1` (`Scripts/DocTools/srs/`); the database section comes from catalogue queries (`Scripts/sql/30-schema-metadata.sql`), not from pgAdmin. No application source code was changed; the test figures are those of `Evidence/20261214-083558` (no new full test run). `Documentation/diagrams/02-class-analysis-engine` was corrected to 12 detectors / 8 rules.

- **Publication** (2026-12-25) The repository is public at `github.com/selimkoksal/RefactorIQ`. Four personal rehearsal notes (`Documentation/00_START_HERE`, `11_EXAM_QUESTIONS`, `12_DEMO_SCRIPT`, `14_TEACHER_COMPARISON`) are kept locally and no longer tracked; the closing section of every other document is now a neutral summary (`Özet`).

## Remaining tasks

- For the student: fill in **Student ID** and **Instructor** on the cover and in the document information table of the SRS (`meta` in `Documentation/SRS/Sources/content.js`, then `Scripts/GenerateSrs.ps1 -SkipDiagrams`), or directly in the Word file.
- For the student: add name and student number to the cover slide; rehearse with `Documentation/00_START_HERE.md`.
- None for the implementation. (The throw-away accounts of the manual verification were deleted on 2026-12-13 at the user's request - see "Final delivery audit" below.)

## Architectural decisions

Recorded in `docs/ARCHITECTURE.md` §3 (D1–D31; D30 `CodeEdit` and D31 the RF011 single-file judgement were added with the rule extension on 2026-12-14). Added during phases 0.2–2: D18 two-layer parser stack protection, D19 Business-level analysis runner instead of a middleware limiter, D20 meaning of `Passes`, D21 single ownership check, D22 authenticated-by-default, D23 `--migrate` mode, D24 transitive security pin, D25 provider-neutral DataAccess, D26 handling of the cluster's superuser password. Added in phase 5: D27 why Business may use `PasswordHasher<User>` (package `Microsoft.Extensions.Identity.Core`, no web framework reference), D28 `ITokenService` receives a DTO, D29 display texts cut to column size and NUL characters refused.

## Environment facts (verified 2026-12-13)

| Item | State |
|---|---|
| OS / shell | Windows 11, PowerShell 5.1, machine culture tr-TR |
| .NET SDK | 10.0.405 (pinned in `global.json`) |
| Node / npm | 22.19.0 / 10.9.3 |
| PostgreSQL | 18.4 binaries in `C:\Program Files\PostgreSQL\18\bin`. **`C:\pgdata\18` (port 5432) is the user's unrelated cluster — never touch it.** |
| RefactorIQ cluster | `%LOCALAPPDATA%\RefactorIQ\pgdata`, port 5433, migration `20261213010107_InitialCreate` applied to `refactoriq` |
| API / UI ports | API `http://localhost:5080`, Vite dev server `http://localhost:5173` |
| Where the cluster and secrets really are | During development the Claude desktop app (a packaged app) redirected `%LOCALAPPDATA%`/`%APPDATA%` to its private storage, so the cluster and the user secrets were invisible to a normal terminal (`Start.ps1`: "cluster does not exist"). On 2026-12-13 both folders were copied to the real profile (`%LOCALAPPDATA%\RefactorIQ`, `%APPDATA%\Microsoft\UserSecrets\refactoriq-webapi-7d1c2f0e`) and `Scripts\Start.ps1` was verified from the user's own terminal. The real copy is authoritative; run the scripts from a normal terminal |

Resolved package versions: EF Core 10.0.16 · Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4 · Microsoft.CodeAnalysis.CSharp 5.0.0 · JwtBearer 10.0.16 · Identity.Core 10.0.16 · Swashbuckle 10.3.1 · xunit 2.9.3 · Mvc.Testing 10.0.16 · React 19.3 · TypeScript 6.0 · Vite 8 · Monaco 0.58 · Playwright 1.66. `dotnet list package --vulnerable --include-transitive`: none.

## Known issues

- A fix rejected by validation in pass 1 is evaluated (and rejected) again in pass 2 when other fixes changed the tree. Harmless: the result is the same; only the fix list shows the rejection per pass.
- Roslyn's parser cannot be cancelled inside its deep-nesting loops; the worst accepted input (nesting 500) parses in about 9 s, below the 15 s limit.
- Overload resolution of deeply nested lambdas (about 370 characters of hostile input) is exponential and cannot be cancelled: the caller gets 408, the analysis slot stays occupied until the work ends, and four such requests make analysis answer 429 until restart. Accepted for a local single-user tool.
- At most 2 000 findings are stored per analysis; `AnalysisResult.Truncated` records the cut but it is not shown in the UI.
- A fix that replaces a value expression by the variable itself can change behaviour for `in` arguments / struct receivers that mutate the same variable, and changes the inferred element name inside a tuple literal; not detected by the semantic snapshot.
- A few shapes (`return(x)==true;`, `return!!x;`, `(a == true)!`) are offered as fixable and then rejected by structural validation (code unchanged, reason shown).
- History search is case-insensitive for ASCII letters only (cluster locale C).
- Tracked file names must be ASCII: the secret scan reads `git ls-files` output.
- The tool reports its own code too (2 Long Method, 8 Long Parameter List findings).
The same list, with explanations, is in `docs/ARCHITECTURE.md` §7.
- RF008–RF012 are deliberately conservative; reported but not fixed: an unused local whose initializer calls something, a `using` declaration, a ref local; an `else if` chain or an else whose names would clash after unfolding; a cast that copies a struct before a member call; a `global using`; any of them with a comment or directive on the affected lines. RF011 reports nothing when the file does not compile on its own. Full list: `Documentation/22_ADVANCED_RULES.md` §12.

- `Scripts/DocTools/srs/Export-SrsPdf.ps1`: Word's PDF export depends on the Windows print spooler. While the default printer (a network printer) was unreachable the export did not return; the script therefore probes the spooler first and, without an answer, only updates the document and exits with code 2. Later runs on the same day exported normally.

## Technical risks

| Risk | Mitigation |
|---|---|
| A rewrite corrupts code or formatting | Round-trip check, per-step semantic comparison and compile validation, regression tests for the safety matrix |
| Turkish machine culture (`tr-TR`) changes string behaviour | Invariant APIs everywhere; determinism test under `tr-TR` |
| Two-day deadline versus scope (docs, deck, E2E) | Main flow first; documented cut list in the plan §10 |
| Frontend was produced by a parallel workflow | Lint/build and a manual browser run verified; Playwright E2E in phase 4 |

## Actual test results

| When | What | Result |
|---|---|---|
| 2026-12-13, end of phase 2 | `dotnet build` (whole solution) | 0 warnings, 0 errors |
| 2026-12-13, end of phase 2 | `dotnet test` (unit) | **234 passed, 0 failed, 0 skipped** |
| 2026-12-13, end of phase 2 | Manual smoke run against the real API + PostgreSQL (register, login, analyse, preview, apply, re-apply, undo ×2, download, history, dashboard, delete, error cases) | All 50 calls returned the expected status and `code` (after fixing one bug: dashboard rule distribution query) |
| 2026-12-13 | `npm run lint`, `npm run build` | Both passed (493 i18n keys, EN/TR in sync) |
| 2026-12-13, end of phase 3 | `dotnet test` Unit / Integration / Architecture | **259 / 89 / 33 passed — 381 total, 0 failed, 0 skipped** (`Evidence/phase3-integration/summary.txt`) |
| 2026-12-13, end of phase 3 | Browser check of the built SPA served by the API | Main flow worked in EN and TR, no console errors |

| 2026-12-13, end of phase 4 | `Scripts\Test.ps1` (everything) | Build PASS · Unit 259 · Integration 89 · Architecture 33 · lint PASS · frontend build PASS · secret scan PASS (379 files) · **E2E 18 passed, 0 failed, 0 skipped** → 399 tests (`Evidence/20261213-080156/summary.txt`) |
| 2026-12-13, end of phase 4 | `Start.ps1`, `Start.ps1 -Dev`, `Stop.ps1`, `ResetDemoData.ps1` (cancel path) run by hand | Worked; ports 5080/5173 free after stop |

First E2E run had one failure and the secret scan one finding; both were wrong expectations of the new checks (the UI shows the translated label "Unauthorized access"; the scan pattern matched `wrongPassword = ...` in a test) and were corrected, not hidden.

| 2026-12-13, end of phase 5 | `Scripts\Test.ps1` (everything, after the review fixes) | Build PASS · **Unit 274 · Integration 94 · Architecture 33** · lint PASS · frontend build PASS · secret scan PASS (405 files) · **E2E 21 passed, 0 failed, 0 skipped** → 422 tests (`Evidence/20261213-125739/summary.txt`) |
| 2026-12-13, end of phase 6 (final run before delivery) | `Scripts\Test.ps1` (everything) | Build PASS · **Unit 274 · Integration 94 · Architecture 33** · lint PASS · frontend build PASS · secret scan PASS (483 files) · **E2E 21 passed, 0 failed, 0 skipped** → 422 tests (`Evidence/20261213-192110/summary.txt`) |
| 2026-12-13, end of phase 6 | Running application checked in a browser (register, dashboard, analyse, preview, rule catalog, history) | No console message; every network request went to `http://localhost:5080` (no external host) |
| 2026-12-13, final delivery audit | `Scripts\Test.ps1` (everything, after moving the generators into the repository) | Build PASS · **Unit 274 · Integration 94 · Architecture 33** · lint PASS · frontend build PASS · secret scan PASS (506 files) · **E2E 21 passed, 0 failed, 0 flaky, 0 skipped** → 422 tests (`Evidence/20261213-195007/summary.txt`) |
| 2026-12-13, final delivery audit | Release application started with `Scripts\Start.ps1` and driven in a browser: register, dashboard, analyse `CombinedSmellsExample`, preview all, apply (3 applied, validation passed), second apply (no change), undo, history, rule catalog (7 rules), admin page as a normal user (access denied), `UnsafeRefactoringExample` (8 findings, 0 auto-fixable), Turkish UI, sign out | All as expected; every request went to `http://localhost:5080`; the application wrote nothing to the console (one browser-generated `401` line for the stale session of a deleted throw-away account). Download, admin logs as admin and delete were not repeated by hand - the E2E tests cover them |
| 2026-12-13, final delivery audit | `Scripts\GenerateDocs.ps1` | Diagrams, test report and deck regenerated from the repository; report text identical to the previous generator's output apart from the run data; deck content identical part by part; opened in PowerPoint (24 slides) |
| 2026-12-14, rule extension | `Scripts\Test.ps1` (everything, first complete run with RF008–RF012) | Build PASS · **Unit 467 · Integration 94 · Architecture 33** · lint PASS · frontend build PASS · secret scan PASS · **E2E 22 passed, 0 failed, 0 flaky, 0 skipped** → 616 tests (`Evidence/20261214-082800/summary.txt`) |
| 2026-12-14, rule extension (final run, after the document updates) | `Scripts\Test.ps1` (everything) | Build PASS · **Unit 467 · Integration 94 · Architecture 33** · lint PASS · frontend build PASS · secret scan PASS (546 files) · **E2E 22 passed, 0 failed, 0 flaky, 0 skipped** → 616 tests (`Evidence/20261214-083558/summary.txt`) |
| 2026-12-14, rule extension | Release application started with `Scripts\Start.ps1` and driven in a browser with a throw-away account: rule catalog (12 rules, 8 automatic fix, 4 suggestion only), analyse `AdvancedRefactoringExample` (16 findings, 13 auto-fixable, reasons shown for the other 3), preview all (13 fixes, 0 rejected, fixed point reached), apply (13 applied; syntax, compilation and semantic validation passed), second apply ("No changes"), undo (13 pending again), Turkish UI (rule names and reasons translated), dashboard by rule | All as expected. The throw-away account and its one analysis were removed afterwards in a guarded transaction; the main database again holds only `admin` and `demo` |
| 2026-12-14, rule extension | `Scripts\GenerateDocs.ps1 -Evidence 20261214-083558` | Diagrams, test report (616 tests) and deck regenerated; deck exported slide by slide through PowerPoint (24 slides) and the changed slides checked by eye |

## Final delivery audit (2026-12-13)

Done in the main session at the user's request, without new features and without changes to application code.

- **Generators in the repository.** `Scripts/GenerateDocs.ps1` + `Scripts/DocTools/` (deck, test report, diagram rendering, slide preview export; pinned `package.json` + lock file). No path outside the repository is used; the deck's theme step is our own (`apply-theme.js`). Diagram rendering uses a fixed Mermaid seed, so repeated runs produce identical files.
- **Deliverables compared with the original brief (sections 22-37) and the approved plan.** Nothing missing: 18 required documents (+4 extra), README sections, 5 diagram kinds (7 diagrams, PNG + SVG), 80 exam questions (>= 50 required), deck topics 1-21 with speaker notes, 28-step demo script with a short fallback, 12 samples, one-command scripts, evidence folders. Still partial, as already recorded in `Documentation/21_DELIVERY_CHECKLIST.md`: pgAdmin was not opened (connection verified with `psql`); the offline check inspected network requests but the network was not physically cut; Rule Catalog and console have no automated UI test.
- **Security and SOLID re-checked by search over the production code.** No `Emit`, scripting, `Process.Start` or reflection loading; no Regex/Formatter/`NormalizeWhitespace` in the engine; no `.Result`/`.Wait()`; no `DateTime.Now`; no TODO; controllers reference no `DbContext`, repository or unit of work; no `switch`/`if` on rule or language id; `[AllowAnonymous]` only on register, login, `/health` and the SPA fallback; `PasswordHash` appears in no DTO; `appsettings.json` holds empty placeholders; only `Languages.CSharp` (and the tests) reference Roslyn. The 33 architecture tests pass.
- **Documents checked against the code.** Every file path and backticked type name in `00_START_HERE`, `21_DELIVERY_CHECKLIST`, the test-report texts, the deck source, README and this file exists in the repository (mechanical check); counts quoted in the documents match (80 questions, 12 samples, 18 screenshots, 7 rules). (State of 2026-12-13; since the rule extension: 13 samples, 12 rules.)
- **Throw-away accounts deleted at the user's request.** After listing and verifying their identities (ids 3-8, non-demo, role User, names `smoke_*`/`other_*`/`uitest_*`, created 2026-12-13, analyses 2-4 and 6-10), the six accounts and their eight analyses were deleted in one guarded transaction on database `refactoriq` (port 5433). The single account created for the final browser check (two analyses) was removed the same way afterwards. The main database now holds only the two demo accounts and no analyses. Audit log rows were kept (40 rows; their user reference is now empty by design, `ON DELETE SET NULL`). The demo accounts, the test database and the user's old cluster were not touched.

## Next steps

None for the implementation. Rehearsal order: `Documentation/00_START_HERE.md`.
