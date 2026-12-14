# RefactorIQ — Architecture

Engineering reference for the system design and the reasons behind it. Update this file whenever a decision changes (and mirror rule changes in `CLAUDE.md`). The Turkish teaching version is `Documentation/02_ARCHITECTURE.md`.

## 1. System overview

A layered monolith running entirely on localhost: a React single-page app talks to an ASP.NET Core Web API, which delegates to Business services, which use repositories (EF Core → PostgreSQL) and a language provider (Roslyn for C#).

```mermaid
flowchart LR
    subgraph View
        P[RefactorIQ.Presentation<br/>React + TypeScript + Monaco]
        W[RefactorIQ.WebApi<br/>Controllers, JWT, Swagger]
    end
    B[RefactorIQ.Business<br/>Services, LanguageRegistry]
    L[RefactorIQ.Languages.CSharp<br/>Roslyn detectors, rules, engine]
    DA[RefactorIQ.DataAccess<br/>Repositories, UnitOfWork]
    D[RefactorIQ.Data<br/>DbContext, Migrations]
    C[RefactorIQ.Common<br/>Entities, DTOs, Enums, Contracts]
    PG[(PostgreSQL 18<br/>localhost:5433)]
    R{{Microsoft Roslyn}}

    P -- HTTP/JSON --> W
    W --> B
    W -. registers .-> L
    B --> DA
    DA --> D
    D --> PG
    L --> R
    B --> C
    L --> C
    DA --> C
    D --> C
    W --> C
```

## 2. Projects and compile-time references

```
Common ← Data ← DataAccess ← Business ← WebApi (composition root)
Common ← Languages.CSharp ←────────────── WebApi
Tests → all
```

| Project | Responsibility | References |
|---|---|---|
| `RefactorIQ.Common` | Entities (POCO), enums, DTOs, error types, options, language-agnostic analysis contracts and models | — |
| `RefactorIQ.Data` | `RefactorDbContext`, `IEntityTypeConfiguration` classes, migrations, migrator | Common |
| `RefactorIQ.DataAccess` | Repository interfaces and implementations, `IUnitOfWork` | Data, Common |
| `RefactorIQ.Business` | Use-case services, `LanguageRegistry`, auth use cases, audit service, DTO mapping | DataAccess, Common |
| `RefactorIQ.Languages.CSharp` | The C# language module: Roslyn context, detectors, refactoring rules, engine, validator | Common |
| `RefactorIQ.WebApi` | HTTP endpoints, authentication/authorization plumbing, exception handling, DI composition | all of the above |
| `RefactorIQ.Tests` | Unit, integration and architecture tests | all |
| `RefactorIQ.Presentation` | SPA (not part of the .NET reference graph) | — |

The runtime call flow is `Presentation → WebApi → Business → DataAccess → Data → PostgreSQL`, with `Business → ILanguageProvider → Languages.CSharp → Roslyn` for analysis.

## 3. Key decisions

| # | Decision | Reason |
|---|---|---|
| D1 | Classic N-tier (Business references DataAccess interfaces) | Matches the course material and the instructor's reference; simple to explain. Business names only interfaces; enforced by architecture tests. |
| D2 | Entities are POCOs in `Common/Entities`; mapping is Fluent API in `Data` | Keeps Business free of EF Core, mirrors the reference repo's `Common/Model`, no EF attributes on entities. |
| D3 | Separate `RefactorIQ.Languages.CSharp` project | "Core does not depend on Roslyn" becomes an assembly-level fact a test can prove. A language is a module: one project + one registration. |
| D4 | Language contracts live in `Common/Analysis` | The language module depends only on Common, so it cannot reach services or repositories. |
| D5 | Provider lookup by `LanguageRegistry` dictionary built from `IEnumerable<ILanguageProvider>` | No `switch`/`if` on language id (OCP). |
| D6 | Detectors and rules are Strategy objects injected as `IEnumerable<…>` | New rule = new class + one registration (OCP); each class has one responsibility (SRP). |
| D7 | Refactoring always recomputed from immutable `OriginalCode` + set of applied fixes | No stale positions, trivial undo, deterministic, client cannot inject code. |
| D8 | One fix at a time on annotated nodes with a fresh semantic model per step | Overlapping fixes are safe; a failing step is rolled back by simply keeping the previous immutable tree. |
| D9 | Validation = diagnostics only (no `Emit`, no execution) | User code is untrusted. |
| D10 | Exceptions carry a stable `Code`; one global handler maps them to ProblemDetails | Uniform errors; the SPA translates by code (i18n). |
| D11 | Backend is UI-language-neutral | Adding a UI language touches only JSON files. |
| D12 | `IUnitOfWork.SaveChangesAsync` per business operation; repositories never save | One operation = one transaction. Audit entries are written on their own short-lived context so they survive a rolled-back operation. |
| D13 | Optimistic concurrency on `Analyses` (PostgreSQL `xmin`) + `expectedVersion` on apply/undo/delete | Concurrent operations cannot corrupt state; stale requests get 409. |
| D14 | Dedicated PostgreSQL cluster (port 5433) with separate migrator / app / test roles | Least privilege; isolation from the user's other cluster and from the test database. |
| D15 | JWT creation in WebApi (`JwtTokenService : ITokenService`), auth use case in Business, user storage in DataAccess | Each concern in the layer that owns it. |
| D16 | Demo mode serves the built SPA from Kestrel on one port; dev mode uses Vite with a proxy | Reliable one-command demo without CORS surprises. |
| D17 | Entities in the API never; hand-written mappers, no AutoMapper | Explicit and explainable. |
| D18 | Two-layer protection against parser stack overflow: `SourceNestingGuard` (plain character count of bracket / angle nesting, limit `MaxBracketNesting = 500`) before parsing, and `LargeStackRunner` (every Roslyn entry point runs on a dedicated 256 MB-stack thread) | Measured: Roslyn's lexer/parser recurse without a guard for nested parentheses, generics, tuples, `not not …` patterns and nested interpolated strings; the resulting `StackOverflowException` cannot be caught and kills the process. A large stack alone was not enough (99 000 parentheses still crashed), and a limit of 2 000 allowed ~9 s parses per bracket kind, so the limit is 500. Post-parse `MaxSyntaxDepth = 250` stays as a third check. |
| D19 | Concurrency and time limits live in `AnalysisRunner` (Business, Singleton) instead of the ASP.NET Core rate limiter | Measured: these parser loops ignore cancellation (a cancel after 1 s still took ~9 s). A middleware limiter would free its slot when the request times out while the work keeps a CPU core. The runner releases a slot only when the work has really ended, so abandoned work cannot pile up. Busy → 429 `analysis.busy`, time limit → 408 `analysis.timeout`. |
| D20 | `Passes` = number of passes that applied at least one fix (0 when nothing changed) | The number shown to the user means "how many rounds changed the code", not "how often the engine looked". |
| D21 | The ownership rule lives in one class, `OwnedAnalysisReader` (injected as `IOwnedAnalysisReader`) | History and refactoring services cannot forget the check; a foreign id gives 404 and an `UnauthorizedAccess` audit entry. The static `EnsureVersion` guard next to it refuses stale writes. |
| D22 | Authorization fallback policy = authenticated user | Secure by default: a new endpoint is protected unless it explicitly allows anonymous access (`register`, `login`, `/health`, the SPA shell). |
| D23 | `--migrate` start-up mode uses the migrator role and exits; the normal start-up only checks for pending migrations and refuses to run on an outdated schema | The running application never holds DDL rights. |
| D24 | Central package management with transitive pinning; `Microsoft.Bcl.Cryptography` pinned to 10.0.16 | The version pulled in by JwtBearer 10.0.16 (10.0.2) has a published advisory (GHSA-jhxf-6qff-p2jg). |
| D25 | DataAccess uses only provider-neutral EF Core APIs (`EF.Functions.Like` + `ToLower`, no `ILike`) | Keeps the "DataAccess does not reference Npgsql" rule true. |
| D26 | The local superuser password of the dedicated cluster is stored DPAPI-encrypted outside the repository; `Setup.ps1` passes role passwords to `psql` through environment variables | No password in a file, command line, log or commit. |
| D27 | Password hashing uses `PasswordHasher<User>` from the stand-alone package `Microsoft.Extensions.Identity.Core`, referenced by Business | The type's namespace is `Microsoft.AspNetCore.Identity` for historical reasons, but the package contains no HTTP, MVC or hosting code. Business has no reference to the ASP.NET Core framework; the architecture test checks assembly references, not `using` lines. |
| D28 | `ITokenService.CreateToken` takes a `UserDto`, not the `User` entity | The entity (with its password hash) never leaves the Business layer, not even towards the token service in WebApi. |
| D29 | Display texts of a finding (`Description`, `SuggestedSnippet`) are cut to their column size in `AnalysisMapper`; source containing a NUL character is refused with 400 | Untrusted source must never turn a database limit into an HTTP 500. The fix itself is always recomputed from `OriginalCode`, so a shortened display text cannot change the result. |
| D30 | A fix is described by a `CodeEdit` (`Substitute`, `SubstituteKeeping`, `Unfold`, `Remove`) returned from `IRefactoringRule.CreateEdit`; `FixableRuleBase` holds the shared detection loop (2026-12-14, with RF008–RF012) | The first three rules only replaced one node by one node. Removing a declaration or a using and unfolding an else block need other tree operations, and they belong in the engine once, not in five rules. The engine keeps the same step order (re-evaluate, edit, validate, roll back); it was extended, not rewritten. A removal has nothing for the semantic comparison to compare, so its safety rests on the rule's preconditions plus the compile check. |
| D31 | RF011 takes the compiler's own CS8019 diagnostic from a compilation of the file without the analysis' implicit global usings | With the implicit usings present, `using System;` would look unused in every file and its removal would break the file as soon as it is compiled on its own. A file that does not compile alone gets no RF011 finding at all. |

## 4. SOLID in the code

| Principle | Where to look |
|---|---|
| SRP | One detector class per smell; `AnalysesController` only translates HTTP; `AnalysisRepository` only queries; `CSharpCodeValidator` only validates. |
| OCP | `CSharpCodeAnalyzer(IEnumerable<ICodeSmellDetector>)`, `CSharpRefactoringEngine(IEnumerable<IRefactoringRule>)`, `LanguageRegistry(IEnumerable<ILanguageProvider>)` — extended by registration, never by editing. |
| LSP | Any `ICodeSmellDetector` can replace another without the analyzer noticing; `FakeLanguageProvider` in tests replaces the C# provider end to end. |
| ISP | `ICodeAnalyzer` / `ICodeRefactorer` / `ICodeValidator` are separate; `IGenericRepository<T>` is small; `IRefactoringRule` extends the detector contract only for the eight fixable rules. |
| DIP | Controllers depend on service interfaces, services on repository interfaces and `ILanguageRegistry`; each layer registers its own implementations in an `Add…()` extension method (`AddRefactorIqData`, `AddDataAccess`, `AddBusiness`, `AddCSharpLanguage`); `Program.cs` (the composition root) calls them and adds the three web-specific bindings. |

Dependency **Inversion** is the design principle (depend on abstractions). Dependency **Injection** is the technique used to supply those abstractions (constructor injection through the ASP.NET Core container).

## 5. Analysis and refactoring flow

```mermaid
sequenceDiagram
    actor U as User
    participant UI as React SPA
    participant API as AnalysesController
    participant S as CodeAnalysisService
    participant Reg as LanguageRegistry
    participant Run as AnalysisRunner
    participant LP as CSharpLanguageProvider
    participant Rep as AnalysisRepository
    participant DB as PostgreSQL

    U->>UI: Analyze
    UI->>API: POST /api/analyses {language, sourceCode}
    API->>S: CreateAsync(request, ct)
    S->>Reg: GetRequired("csharp")
    Reg-->>S: ILanguageProvider
    S->>Run: RunAsync(work, ct)
    Note over Run: concurrency slot + time limit
    Run->>LP: Analyzer.Analyze(source, ct)
    Note over LP: parse → compilation → semantic model → detectors
    LP-->>Run: AnalysisResult (findings, validation)
    Run-->>S: AnalysisResult
    S->>Rep: Add(analysis + smells + suggestions)
    S->>DB: UnitOfWork.SaveChangesAsync (one transaction)
    S-->>API: AnalysisDetailDto
    API-->>UI: 201 Created
    UI-->>U: findings, markers, suggestions
```

```mermaid
sequenceDiagram
    participant UI as React SPA
    participant API as RefactoringController
    participant S as RefactoringService
    participant E as CSharpRefactoringEngine
    participant DB as PostgreSQL

    UI->>API: POST /refactor/apply {mode, smellIds, expectedVersion, previewHash}
    API->>S: ApplyAsync(id, request, ct)
    S->>DB: load analysis (ownership + version check)
    Note over S,E: every engine and validator call goes through AnalysisRunner.RunAsync
    S->>E: Refactor(OriginalCode, applied ∪ selected, ct)
    loop each target, innermost first
        E->>E: preconditions on fresh SemanticModel
        E->>E: rewrite node
        E->>E: validate (syntax, round-trip, semantics, compile)
        alt validation fails
            E->>E: roll back this step, record reason
        end
    end
    E-->>S: RefactoringOutcome
    S->>S: independent validation of final text
    S->>DB: save RefactoredCode + statuses (409 on stale version)
    S-->>API: RefactoringResultDto
    API-->>UI: 200 OK
```

## 6. Extending the system

**New code smell (detection only):** add a class implementing `ICodeSmellDetector` in `RefactorIQ.Languages.CSharp/Detectors`, register it in `AddCSharpLanguage()`, add `rules.<RuleId>` texts to the `en` and `tr` locale files, add unit tests. No service changes.

**New automatic refactoring:** derive from `FixableRuleBase` (`IsMatch`, optional `IsSmell`, `Evaluate`, `CreateEdit`, `Describe`) — or from `RefactoringRuleBase` (`CreateReplacement`) when the fix turns one node into one node — register it with `AddRefactoringRule<T>()`, add the locale texts, cover the safety cases with tests. The engine applies validation and rollback automatically. RF008–RF012 were added exactly this way; no analyzer, service, controller, schema or React component changed.

**Edit kinds (`CodeEdit`):** a rule describes its fix as `Substitute` (node → node, the whole old node keeps its meaning), `SubstituteKeeping` (node → node, only the named part is compared: a removed cast type), `Unfold` (statement → several statements) or `Remove` (the node goes with its own line; lines above it are kept). The engine performs the edit, marks the new nodes and runs the same validation for all kinds. For a removal nothing is "preserved", so the semantic comparison has nothing to compare: its safety rests on the rule's preconditions and the compile check. That is why RF008 only removes declarations whose initializer provably does nothing and RF011 relies on the compiler's own CS8019 diagnostic, taken from a compilation of the file on its own (without the implicit global usings).

**New programming language:** create `RefactorIQ.Languages.<X>` referencing only Common, implement `ILanguageProvider` (descriptor, rules, samples, analyzer, refactorer, validator) with the language's own parser, add `Add<X>Language()` to `Program.cs`. The database already stores `Language` per analysis; the SPA reads languages and the Monaco language id from `GET /api/languages`.

**Future AI assistance:** an optional component behind its own interface in Business (for example an explanation service consuming `CodeSmellFinding`s), never inside the deterministic engine. Nothing for it exists today, by design.

## 7. Current limits

Single C# file per analysis; references limited to the local .NET runtime assemblies; no external package resolution; eight automatic refactorings (four rules are detection-only); behavioural equivalence is checked by preconditions and semantic comparison, not proven; no refresh tokens or server-side token revocation (a disabled account is refused at login and at `/api/auth/me`; a token issued earlier stays valid on other endpoints until it expires, 60 minutes); localhost only.

Further known limits, each verified during the independent review:

- **Compiler work that cannot be cancelled.** Overload resolution of deeply nested lambdas (about 18 nested `N(x => …)` calls against three overloads, roughly 370 characters) is exponential and Roslyn does not observe cancellation there. The caller gets 408 after the time limit, but the analysis slot stays occupied until the work really ends; four such requests make analysis answer 429 until the application is restarted. Accepted for a local single-user tool; a real fix needs a killable worker process.
- **Finding cap.** At most `AnalysisOptions.MaxFindings` (2 000) findings are stored per analysis. The analyzer reports the cut through `AnalysisResult.Truncated`, but the flag is not stored or shown in the UI.
- **Aliasing and tuple names.** A fix that replaces a value expression by the variable itself (`F(x == true)` → `F(x)`) changes behaviour when the callee takes the argument by `in` reference or is a struct receiver and mutates the same variable; inside a tuple literal the fix changes the inferred element name. The semantic snapshot compares only the rewritten node, so these cases are not detected.
- **Advertised but rejected fixes.** A few shapes (`return(x)==true;`, `return!!x;`, `(a == true)!`) are offered as fixable and then rejected by the engine's structural validation; the code stays unchanged and the rejection reason is shown.
- **Detector scope.** RF004 does not measure top-level statements (RF007 does); RF005 does not count primary-constructor parameters; RF006 exempts initializers but not expression-bodied properties. The tool flags its own code as well (2 Long Method, 8 Long Parameter List findings); thresholds are configurable in `AnalysisOptions`.
- **History search** is case-insensitive for ASCII letters only, because the dedicated cluster uses locale C.
- **Uploads** must be UTF-8 text; a file in another code page is refused in the browser instead of being altered.
- **Drafts** live in the browser page only: code that was not analysed yet is lost when the user leaves the analyzer page.
