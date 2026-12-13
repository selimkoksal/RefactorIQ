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
| D21 | The ownership rule lives in one class, `OwnedAnalysisReader` | History and refactoring services cannot forget the check; a foreign id gives 404 and an `UnauthorizedAccess` audit entry. |
| D22 | Authorization fallback policy = authenticated user | Secure by default: a new endpoint is protected unless it explicitly allows anonymous access (`register`, `login`, `/health`, the SPA shell). |
| D23 | `--migrate` start-up mode uses the migrator role and exits; the normal start-up only checks for pending migrations and refuses to run on an outdated schema | The running application never holds DDL rights. |
| D24 | Central package management with transitive pinning; `Microsoft.Bcl.Cryptography` pinned to 10.0.16 | The version pulled in by JwtBearer 10.0.16 (10.0.2) has a published advisory (GHSA-jhxf-6qff-p2jg). |
| D25 | DataAccess uses only provider-neutral EF Core APIs (`EF.Functions.Like` + `ToLower`, no `ILike`) | Keeps the "DataAccess does not reference Npgsql" rule true. |
| D26 | The local superuser password of the dedicated cluster is stored DPAPI-encrypted outside the repository; `Setup.ps1` passes role passwords to `psql` through environment variables | No password in a file, command line, log or commit. |

## 4. SOLID in the code

| Principle | Where to look |
|---|---|
| SRP | One detector class per smell; `AnalysesController` only translates HTTP; `AnalysisRepository` only queries; `CSharpCodeValidator` only validates. |
| OCP | `CSharpCodeAnalyzer(IEnumerable<ICodeSmellDetector>)`, `CSharpRefactoringEngine(IEnumerable<IRefactoringRule>)`, `LanguageRegistry(IEnumerable<ILanguageProvider>)` — extended by registration, never by editing. |
| LSP | Any `ICodeSmellDetector` can replace another without the analyzer noticing; `FakeLanguageProvider` in tests replaces the C# provider end to end. |
| ISP | `ICodeAnalyzer` / `ICodeRefactorer` / `ICodeValidator` are separate; `IGenericRepository<T>` is small; `IRefactoringRule` extends the detector contract only for the three fixable rules. |
| DIP | Controllers depend on service interfaces, services on repository interfaces and `ILanguageRegistry`; concrete classes are chosen only in `Program.cs`. |

Dependency **Inversion** is the design principle (depend on abstractions). Dependency **Injection** is the technique used to supply those abstractions (constructor injection through the ASP.NET Core container).

## 5. Analysis and refactoring flow

```mermaid
sequenceDiagram
    actor U as User
    participant UI as React SPA
    participant API as AnalysesController
    participant S as CodeAnalysisService
    participant Reg as LanguageRegistry
    participant LP as CSharpLanguageProvider
    participant Rep as AnalysisRepository
    participant DB as PostgreSQL

    U->>UI: Analyze
    UI->>API: POST /api/analyses {language, sourceCode}
    API->>S: AnalyzeAsync(request, ct)
    S->>Reg: GetRequired("csharp")
    Reg-->>S: ILanguageProvider
    S->>LP: Analyzer.Analyze(source, ct)
    Note over LP: parse → compilation → semantic model → detectors
    LP-->>S: AnalysisResult (findings, validation)
    S->>Rep: AddAsync(analysis + smells + suggestions)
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
    API->>S: ApplyAsync(id, selection, ct)
    S->>DB: load analysis (ownership + version check)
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

**New automatic refactoring:** implement `IRefactoringRule` (`IsMatch`, `Evaluate`, `CreateReplacement`), register it, cover the full safety matrix with tests. The engine applies validation and rollback automatically.

**New programming language:** create `RefactorIQ.Languages.<X>` referencing only Common, implement `ILanguageProvider` (descriptor, rules, samples, analyzer, refactorer, validator) with the language's own parser, add `Add<X>Language()` to `Program.cs`. The database already stores `Language` per analysis; the SPA reads languages and the Monaco language id from `GET /api/languages`.

**Future AI assistance:** an optional component behind its own interface in Business (for example an explanation service consuming `CodeSmellFinding`s), never inside the deterministic engine. Nothing for it exists today, by design.

## 7. Current limits

Single C# file per analysis; references limited to the local .NET runtime assemblies; no external package resolution; three automatic refactorings; behavioural equivalence is checked by preconditions and semantic comparison, not proven; no refresh tokens or server-side token revocation; localhost only.
