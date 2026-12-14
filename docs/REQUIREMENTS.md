# RefactorIQ — Requirements

Condensed, authoritative requirement list derived from the project brief. `CLAUDE.md` holds the rules; this file holds the *what*.

## 1. Product

**RefactorIQ** — Automated Code Smell Detection and Safe, Repeatable Refactoring Tool.
A local web application (Chrome/Edge → ASP.NET Core API → PostgreSQL, all on one machine) that analyses user-supplied C# source statically, reports code smells with explanations, and automatically applies only those refactorings whose safety can be verified. It is not a Regex tool, not a text replacer and not an AI chatbot. After the initial install it must work fully offline.

## 2. Functional requirements

### 2.1 Analysis
- FR-A1 Accept C# source typed, pasted, loaded from a sample, or uploaded as a `.cs` file.
- FR-A2 The request names the programming language (`"language": "csharp"`); unsupported languages are rejected with a controlled error.
- FR-A3 Build a syntax tree, compilation and semantic model with Roslyn; run all registered detectors on one shared context.
- FR-A4 Each finding carries: rule id, rule name, category, severity, description, start/end line and column, source span, code snippet, why it is a problem, suggestion, auto-fix availability, refactoring status, validation status, and the reason when it cannot be fixed automatically.
- FR-A5 Source with syntax errors is stored with status `InvalidSource` and its diagnostics; no smells are reported.
- FR-A6 Source with compile errors (e.g. unresolved external types) is analysed, but automatic fixes are disabled and the reason is shown.

### 2.2 Rules

| Rule | Detection | Suggestion | Auto-fix | Default threshold |
|---|---|---|---|---|
| RF001 Redundant Boolean Comparison | yes | yes | yes | — |
| RF002 Redundant If-Else | yes | yes | yes | — |
| RF003 Double Negation | yes | yes | yes | — |
| RF004 Long Method | yes | yes | no | > 30 meaningful lines |
| RF005 Long Parameter List | yes | yes | no | > 4 parameters |
| RF006 Magic Number | yes | yes | no | allowed: -1, 0, 1 |
| RF007 Deep Nesting | yes | yes | no | depth > 3 |
| RF008 Unused Local Variable | yes | yes | yes | — |
| RF009 Redundant Else | yes | yes | yes | — |
| RF010 Redundant Cast | yes | yes | yes | — |
| RF011 Unused Using Directive | yes | yes | yes | — |
| RF012 Redundant Parentheses | yes | yes | yes | — |

Severities and thresholds are documented heuristics, not absolute quality measures. Thresholds are configurable centrally (`AnalysisOptions`); each rule's severity is fixed in its `RuleDescriptor`. RF008–RF012 were added after the first delivery (2026-12-14): 12 analysis rules, 8 of them with an automatic fix. For every fixable rule, a finding whose fix cannot be verified as safe is reported with a reason and left unchanged.

### 2.3 Refactoring
- FR-R1 Preview: compute the refactored code without persisting; show a side-by-side diff and real validation results.
- FR-R2 Apply a single fix, or apply all safe fixes (to a fixed point).
- FR-R3 Undo the most recent apply operation.
- FR-R4 Download original or refactored code.
- FR-R5 Original code is never modified.
- FR-R6 Safety pipeline per fix: rule preconditions (semantic) → rewrite → syntax validation → structural round-trip → semantic comparison (types, conversions, symbols, side-effect order) → compilation validation → rollback on any failure with a recorded reason.
- FR-R8 Safety cases covered for RF008–RF012: side effects, exception behaviour and object lifetime of a removed initializer (RF008); control flow, variable scope, name shadowing and `using` lifetime when an else block is unfolded (RF009); value-type copies, overload resolution and binding when a cast is removed (RF010); the single-file limit, implicit global usings, `global using` and disabled code (RF011); operator precedence and evaluation order, guaranteed by the structural round-trip (RF012). Comments, preprocessor directives, expression trees and `CallerArgumentExpression` contexts are handled wherever they can occur.
- FR-R7 Safety cases covered for RF001–RF003: nullable types, `dynamic`, user-defined operators, implicit/explicit conversions, expression trees, operator precedence, parenthesised expressions, side effects, overload resolution, trivia/comments, preprocessor directives, `CallerArgumentExpression` contexts.
- FR-R8 Determinism: same source + same rule versions + same configuration ⇒ same findings, positions, suggestions, order and refactored source (operational metadata excluded).
- FR-R9 Idempotence: refactoring already-refactored code changes nothing.
- FR-R10 Overlapping transformations never use stale nodes or spans.

### 2.4 Users, history, administration
- FR-U1 Register, login, logout (client-side token removal), current user.
- FR-U2 Roles `User` and `Admin`. Users see only their own analyses; a foreign id never leaks data.
- FR-U3 Analysis history: list, reopen (original code, findings, suggestions, final code), delete.
- FR-U4 Dashboard from real database data: total analyses, findings, auto-fixable findings, applied refactorings, severity distribution, recent analyses.
- FR-U5 Rule catalog: id, description, severity, detection conditions, before/after example, auto-fix availability, safety conditions.
- FR-U6 Admin-only audit log screen.
- FR-U7 `GET /api/languages` lists supported languages (currently only C#).

### 2.5 Logging and audit
`ILogger` application logging plus database `AuditLogs` for: registration, successful/failed login, analysis started/completed/failed, refactoring requested/applied/rejected, validation failed, analysis deleted, unauthorized access attempt, application error.

### 2.6 User interface
Dark, professional developer-tool look (sidebar, cards, consistent typography and spacing, accessible contrast, responsive, loading/empty/error states). Pages: Login, Register, Dashboard, Code Analyzer, Refactoring Preview, Analysis History, Rule Catalog, Admin Logs. Monaco editor with C# highlighting and Monaco diff editor. Bilingual EN (default) / TR with a persistent switch covering menus, buttons, notifications, findings, rule descriptions and error messages.

## 3. Non-functional requirements

- NFR-1 **Architecture:** N-tier — Common, Data, DataAccess, Business, View (WebApi + Presentation); no cyclic references; SOLID demonstrable in code.
- NFR-2 **Extensibility:** language-provider architecture; a new language or rule requires no change to core services or schema.
- NFR-3 **Persistence:** PostgreSQL + EF Core Code First migrations; tables Users, Analyses, CodeSmells, RefactoringSuggestions, AuditLogs with keys, constraints, indexes; UTC timestamps.
- NFR-4 **Security:** hashed passwords, validated JWT, role + ownership authorization, input and upload validation, secret management, safe error handling, no sensitive data in logs or responses, user code never executed.
- NFR-5 **Resource protection:** maximum source size, analysis timeout with cancellation, concurrency limit, complexity limit, fixed-point pass limit.
- NFR-6 **Consistency:** concurrent apply/undo/delete on one analysis must not corrupt state; stale requests get HTTP 409.
- NFR-7 **Operability:** one-command start/stop/test scripts for Windows; no admin rights after the SDK install.
- NFR-8 **Offline:** no CDN, no external API at runtime.
- NFR-9 **Understandability:** clean, conventional C#; Turkish learning material for every important file.

## 4. REST API (summary)

```
POST /api/auth/register      POST /api/auth/login        GET /api/auth/me
GET  /api/languages          GET  /api/languages/{id}/samples
GET  /api/rules
POST /api/analyses           GET  /api/analyses          GET /api/analyses/{id}     DELETE /api/analyses/{id}
GET  /api/analyses/{id}/smells
POST /api/analyses/{id}/refactor/preview | apply | undo
GET  /api/analyses/{id}/download
GET  /api/dashboard          GET  /api/admin/logs        GET /health
```
Status codes used: 200, 201, 204, 400, 401, 403, 404, 408, 409, 413, 422, 429, 500. Errors are ProblemDetails with a stable `code`.

## 5. Deliverables

Working application · automated tests with real evidence (`Evidence/`) · sample C# files (`Samples/`) · scripts (`Scripts/`) · `README.md` · Turkish documentation set (`Documentation/01…18`) · UML class, ER, architecture and sequence diagrams · ≥ 50 exam questions with answers · demo script · Turkish PowerPoint with speaker notes · final delivery report.

## Definition of Done

Environment
- [ ] .NET 10 SDK, Node/npm, PostgreSQL cluster running; pgAdmin can inspect the database; migrations apply cleanly.

Architecture
- [ ] Common, Data, DataAccess, Business, WebApi, Presentation, Languages.CSharp, Tests exist with the documented reference graph and no cycles.
- [ ] Entities, DbContext, DbSets, generic + specific repositories, interfaces, DI registrations in place.
- [ ] All five SOLID principles demonstrable with real classes.
- [ ] Core has no Roslyn dependency; fake language provider test passes.

Core features
- [ ] Type / paste / upload `.cs`; real Roslyn analysis; twelve rules work; eight auto-fixes work.
- [ ] Positions correct; suggestions explainable.
- [ ] Syntax validation, semantic preconditions, semantic comparison and compilation validation run for real.
- [ ] Unsafe transformations are refused with a reason.
- [ ] Determinism and idempotence tests pass.
- [ ] Original preserved; undo works; diff works; download works; history persisted.
- [ ] Resource limits and concurrency (409) behave as specified.

Security
- [ ] Register/login; hashed passwords; JWT validated; roles; ownership checks; audit log; no sensitive data in responses or logs; user code never executed.

UI
- [ ] All pages work against the real API; Monaco and diff editor work; EN/TR switch works; every button is functional; no critical console errors.

Quality and delivery
- [ ] Backend and frontend build; unit, architecture, integration and browser tests actually run; outputs stored.
- [ ] README, Turkish docs, diagrams, ≥ 50 Q&A, demo script, PowerPoint, samples, one-command start, known limitations.
- [ ] Works offline after installation.

A box is ticked only when verified for real.
