# RefactorIQ — Project Instructions

Persistent rules for every Claude Code session in this repository. Keep this file short, accurate and free of secrets.
Detailed material lives in: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) · [PROJECT_STATUS.md](PROJECT_STATUS.md) (read this first to learn the current phase).

## 1. Objectives and scope

RefactorIQ is a local full-stack web application that statically analyses **C#** source code, detects code smells and applies **safe, deterministic, idempotent** refactorings. It is a university software-engineering project: the instructor will open the code and ask about SOLID, layering, interfaces, repositories, DI, EF Core and PostgreSQL. Every class must be simple enough for a student to explain.

- In scope: single-file C# analysis; rules RF001–RF012; auto-fix for RF001–RF003 and RF008–RF012; auth; history; audit log; bilingual UI.
- Out of scope: multi-file/solution analysis, NuGet resolution, other languages (architecture must allow them), any AI/LLM, any cloud or paid service, executing user code.
- Priority: a complete, tested analyze → preview → apply → undo flow beats any additional feature.

## 2. Technology stack (pinned; do not upgrade majors without recording the reason)

.NET 10 LTS · ASP.NET Core Web API · EF Core 10 + Npgsql 10 (Code First, migrations) · PostgreSQL 18 (dedicated local cluster, port 5433) · Microsoft Roslyn (`Microsoft.CodeAnalysis.CSharp`) · JWT Bearer · Swashbuckle · xUnit · React 19 + TypeScript 6 + Vite 8 · Monaco Editor (bundled locally) · react-i18next · Playwright.
Versions are pinned centrally in `Directory.Packages.props`, `global.json` and `package-lock.json`. NuGet "latest" is already 11.x — always pin 10.x explicitly.

## 3. Architectural boundaries and dependency rules

```
Common ← Data ← DataAccess ← Business ← WebApi (composition root)
Common ← Languages.CSharp ←────────────── WebApi
Tests → all        Presentation (npm; talks to WebApi over HTTP only)
```

| Project | Owns | Must NOT reference |
|---|---|---|
| `RefactorIQ.Common` | entities (POCO), enums, DTOs, errors, options, language-agnostic analysis contracts | any package, any other project |
| `RefactorIQ.Data` | `RefactorDbContext`, Fluent configurations, migrations | DataAccess, Business, WebApi, Roslyn |
| `RefactorIQ.DataAccess` | `Interfaces/` + `Concrete/` repositories, `IUnitOfWork` | Business, WebApi, Roslyn, Npgsql |
| `RefactorIQ.Business` | use-case services, `ILanguageRegistry`, `ITokenService`, `ICurrentUser` | EF Core, Npgsql, Roslyn, ASP.NET Core, Data |
| `RefactorIQ.Languages.CSharp` | everything Roslyn: context, detectors, rules, engine, validator | Business, DataAccess, Data, WebApi |
| `RefactorIQ.WebApi` | controllers, HTTP/auth plumbing, DI composition | — (never put business logic here) |

Hard rules:
- Controllers call Business interfaces only — never `DbContext`, never repositories.
- Roslyn types (`SyntaxTree`, `SemanticModel`, `SyntaxNode`, …) never appear in Common, Business, DTOs, entities or API contracts.
- Entities never leave the API; map to DTOs. Never return `PasswordHash`.
- No cyclic project references. Only the main session edits `.csproj`, `package.json`, `Program.cs`.
- Architecture tests in `RefactorIQ.Tests/Architecture` enforce these rules — keep them green.

## 4. Design principles

SOLID is a graded requirement and must be visible in real code, not only in documents:
- **SRP** one reason to change per class (one detector = one smell; a controller only translates HTTP).
- **OCP** new rule or new language = new class + one DI registration; no `switch`/`if` chains on rule id or language id.
- **LSP** every `ICodeSmellDetector` / `ILanguageProvider` honours the same contract (no throwing for "unsupported", deterministic ordering, no side effects).
- **ISP** small interfaces (`ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator`; a 7-method generic repository). Never add `DeleteAll`-style methods.
- **DIP** constructor injection of abstractions; lifetimes: stateless detectors/rules/providers/registry = Singleton, services/repositories/UoW/DbContext = Scoped. Never capture a Scoped service in a Singleton.

Also DRY, KISS, YAGNI. Do not add an interface, layer, pattern or package without a present need. Forbidden here: microservices, CQRS, MediatR, event sourcing, message brokers, Redis, Docker, reflection-based plugin loading.

## 5. Coding and naming conventions

- Code, identifiers, database names and commit messages are **English**. Academic documentation and the presentation are **Turkish**.
- Standard C# conventions: PascalCase types/members, camelCase locals, `I` prefix for interfaces, `Async` suffix, `_camelCase` private fields, file-scoped namespaces, one public class per file; small related interfaces, records, enums and exceptions are grouped in one feature file (`Contracts.cs`, `Models.cs`, `Enums.cs`, `*Dtos.cs`).
- `Nullable` enabled, warnings are errors. `async/await` end to end with `CancellationToken` propagated; no `.Result` / `.Wait()`.
- Small methods, descriptive names, guard clauses. Comments explain **why**, not what. No commented-out code, no stray TODOs, no dead classes.
- Culture safety: the dev machine runs `tr-TR`. Use `InvariantCulture`, `ToUpperInvariant`, `StringComparison.Ordinal*` everywhere.
- Time: UTC only (`DateTime.UtcNow`, `...Utc` suffix on properties).

## 6. Language-agnostic architecture

- Core contracts live in `RefactorIQ.Common/Analysis`: `ILanguageProvider`, `ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator` plus plain models (`CodeSmellFinding`, `SourceLocation`, `RuleDescriptor`, `RefactoringOutcome`, `ValidationReport`, …).
- `LanguageRegistry` (Business) resolves a provider from `IEnumerable<ILanguageProvider>` by id. An unknown id raises `UnsupportedLanguageException` → HTTP 400 `language.unsupported`.
- Only C# is implemented. `GET /api/languages` returns only C#. Never ship placeholder providers, fake results or disabled buttons for other languages.
- Adding a language: new `RefactorIQ.Languages.<X>` project implementing `ILanguageProvider` + one `Add<X>Language()` call in `Program.cs`. No change to Business, DataAccess, Data or the database schema.

## 7. Roslyn analysis and refactoring requirements

- Parse once per analysis into a shared `CSharpAnalysisContext` (tree, compilation, semantic model). Rebuild the context whenever the source changes — never reuse stale nodes or spans.
- Never use Regex or `string.Replace` to analyse or transform code. Never use the Formatter or `NormalizeWhitespace`; preserve trivia and line endings byte for byte.
- Rules: RF001 Redundant Boolean Comparison, RF002 Redundant If-Else, RF003 Double Negation (detect + auto-fix); RF004 Long Method, RF005 Long Parameter List, RF006 Magic Number, RF007 Deep Nesting (detect + suggest only); RF008 Unused Local Variable, RF009 Redundant Else, RF010 Redundant Cast, RF011 Unused Using Directive, RF012 Redundant Parentheses (detect + auto-fix). Thresholds come from `AnalysisOptions`, never hard-coded in detectors.
- Determinism: findings ordered by `(SpanStart, SpanLength, RuleId)`; no clocks, GUIDs, randomness or unordered-collection iteration inside the engine.
- A fixable rule derives from `FixableRuleBase` (or `RefactoringRuleBase` when one node becomes one node) and describes its fix as a `CodeEdit` (`Substitute`, `SubstituteKeeping`, `Unfold`, `Remove`). A removal is not covered by the engine's semantic comparison: the rule's own preconditions must prove that the removed code has no effect.
- RF011 judges a file compiled on its own, without the implicit global usings the analysis assumes; never report a using as unused on the strength of those.
- Idempotence: `Refactor(Refactor(x)) == Refactor(x)`; "apply all" runs to a fixed point with a pass limit.

## 8. Refactoring safety requirements

- **Never execute user code. Never call `Emit` in production code.** Validation uses Roslyn diagnostics only.
- A successful compilation is **not** proof of behavioural equivalence. Never claim equivalence in code, UI or docs; the claim is "precondition-checked, semantically compared and compiler-validated".
- Auto-fix only when every precondition is verified with the `SemanticModel`. If safety cannot be verified: report the finding, explain why, do **not** fix. Cases that must be handled and regression-tested for each fixable rule (where they can occur): nullable types, `dynamic`, user-defined operators, implicit/explicit conversions, expression trees, operator precedence, parenthesised expressions, side effects, overload resolution, trivia/comments, preprocessor directives, `CallerArgumentExpression` contexts.
- Each transformation step: re-evaluate preconditions on a fresh semantic model → rewrite → validate (syntax, structural round-trip, semantic comparison before/after, no new compile errors) → on failure roll that step back and record the reason.
- The original source is immutable. Results are always recomputed from `OriginalCode` on the server; never trust code or positions sent back by the client.
- Source with syntax errors: no detection. Source with compile errors: detection only, auto-fix disabled with an explicit reason.

## 9. Security standards

- Treat submitted source code as untrusted data: size limit, analysis timeout with cancellation, concurrency limit, syntax-depth/complexity limit, fixed-point pass limit. Failures return controlled errors, never crash the process.
- Roslyn's parser can overflow the stack on deeply nested input and cannot be cancelled there. Never call Roslyn outside `LargeStackRunner`, never parse before `SourceNestingGuard`, and run every analyzer/refactorer/validator call through `IAnalysisRunner` (concurrency slots + time limit; a slot is released only when the work really ends). Do not replace the runner with a middleware rate limiter.
- Passwords: `PasswordHasher<User>` only. JWT: validate issuer, audience, lifetime and signing key.
- Authorization: roles `User`/`Admin`; every endpoint requires authentication unless marked `[AllowAnonymous]` (fallback policy); resource ownership is enforced in Business by `OwnedAnalysisReader` (`IOwnedAnalysisReader`) (a foreign id returns 404 and is audited). Frontend route guards are not security.
- Secrets (connection strings, JWT key, seed passwords) live only in .NET User Secrets or environment variables. Never in source, `appsettings*.json`, docs, commits, logs or chat.
- Never log or return: passwords, password hashes, tokens, keys, connection strings, full user source code.
- File upload: `.cs` only, sanitise the file name, never write user files to arbitrary paths, never render user code as HTML.
- Errors are RFC 7807 ProblemDetails with a stable `code`; no stack traces to clients.

## 10. Database and migration rules

- PostgreSQL only (never SQLite / SQL Server / EF InMemory). Dedicated cluster at `%LOCALAPPDATA%\RefactorIQ\pgdata`, port **5433**, `listen_addresses='localhost'`, `scram-sha-256`.
- **Never touch `C:\pgdata\18` or port 5432** — that is the user's unrelated cluster.
- Roles: `refactoriq_migrator` (schema owner, migrations only), `refactoriq_app` (DML only, used at runtime), `refactoriq_test` (owns only `refactoriq_test`). No superuser at runtime.
- Schema changes only through EF Core migrations in `RefactorIQ.Data` (`dotnet ef migrations add <Name> --project RefactorIQ.Data --startup-project RefactorIQ.Data`). Never edit an applied migration.
- Repositories do not call `SaveChanges`; one business operation = one `IUnitOfWork.SaveChangesAsync` = one transaction. `Analyses` rows carry an optimistic concurrency token; stale writes return 409.
- Tests and reset scripts must verify the database name before any destructive statement.

## 11. Frontend and internationalization standards

- `RefactorIQ.Presentation/src`: `app/`, `api/`, `auth/`, `i18n/`, `components/`, `pages/`, `styles/`. All HTTP goes through `api/http.ts`.
- No hard-coded UI strings in components: every user-visible text comes from `i18n/locales/{en,tr}/*.json`. EN is the default; EN and TR must have identical keys (`npm run lint` checks this). No translation APIs.
- The backend is language-neutral: findings carry `ruleId` + English `message` + arguments; errors carry `code`. The frontend translates via `rules.<RuleId>.*`, `errors.<code>`, `reasons.<ReasonCode>` and falls back to the backend text.
- Offline-first: Monaco, fonts and icons are bundled from npm packages; no CDN requests.
- No decorative or non-functional controls; every button calls a real endpoint. Show loading, empty and error states. Never show a validation result the backend did not produce.
- Keep it simple: React Context + hooks; no Redux, no UI framework, no chart library.

## 12. Testing requirements

- xUnit in `RefactorIQ.Tests` (`Unit/`, `Integration/`, `Architecture/`, selected by `[Trait("Category", …)]`); Playwright in `RefactorIQ.Presentation/e2e`.
- Integration tests use the real PostgreSQL test database `refactoriq_test`.
- Every detector: positive, negative, boundary and false-positive cases. Every fixable rule: the full safety matrix from §8. Engine: determinism, idempotence, overlapping fixes, rollback.
- Quality over count. Never weaken or delete a failing test to make it pass; find the root cause.
- **Never report a test as passed unless it was actually run and passed.** Report real PASS/FAIL/SKIP numbers; store outputs under `Evidence/`.
- Commands: `dotnet build` · `dotnet test` · `npm run lint` · `npm run build` · `npx playwright test` · or `Scripts/Test.ps1` for everything.

## 13. Git workflow

- Branch `main`, small commits at logical milestones, Conventional Commit prefixes (`chore:`, `feat:`, `fix:`, `test:`, `docs:`).
- Never push to a remote and never publish the repository unless the user explicitly asks.
- Never commit secrets, `node_modules`, `bin/obj`, `wwwroot` build output or personal files. Commit lock files and migrations.
- Never rewrite history or create fake history.

## 14. Documentation requirements

- `docs/` — English engineering reference (requirements, architecture decisions, plan). Update `docs/ARCHITECTURE.md` and this file whenever an architectural decision changes.
- `Documentation/` — Turkish academic material (walkthrough, SOLID, Q&A, demo script, test report…). Must describe the real code: no invented classes, no unimplemented features.
- Generated deliverables — the diagram images, `Documentation/13_TEST_REPORT.md` and `Documentation/RefactorIQ_Sunum.pptx` — are produced by `Scripts/GenerateDocs.ps1` (`Scripts/DocTools/`) from the `.mmd` sources and a fully passed `Evidence/<run>/` folder. Change the generator or its template, never the output by hand.
- `Documentation/SRS/` — the English Software Requirements Specification (`.docx`, `.pdf`, `.md`) is generated by `Scripts/GenerateSrs.ps1` from `Documentation/SRS/Sources/*.js`; the build fails on any requirement, use case, test or source reference that does not exist. Edit the sources, never the output.
- `PROJECT_STATUS.md` — update at the end of every phase: completed, remaining, current phase, decisions, known issues, risks, **actual** test results, next steps.

## 15. Prohibited practices

- Presenting unfinished features as done; fake analysis results; fake test results; hard-coded dashboard numbers; showing "Passed" for a check that did not run.
- Executing user code; plaintext passwords; secrets in source; silently replacing PostgreSQL.
- Business logic in controllers; layers that exist only as folder names; copying the instructor's repository (no licence — concepts only).
- Destructive actions on user data, other projects or the system without explicit user confirmation.

## 16. Definition of Done (per change)

1. Builds with zero warnings (`dotnet build`, `npm run build`).
2. Relevant tests written and actually passing; architecture tests green.
3. Dependency rules in §3 respected; no secrets added.
4. UI strings present in both `en` and `tr`.
5. `PROJECT_STATUS.md` (and docs if a decision changed) updated.
6. Committed with a descriptive message.

The full delivery checklist is in [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md#definition-of-done).
