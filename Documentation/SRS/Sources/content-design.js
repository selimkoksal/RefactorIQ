// Sections 7 - 9 of the RefactorIQ SRS: architecture and design models, database design,
// code analysis and refactoring model.
'use strict';

module.exports = function designSections(c, facts) {
  const { rules, schema } = c;
  const { fixable } = facts;

  // ------------------------------------------------------------------------------------------- 7 Architecture
  c.h1('7 System Architecture and Design Models');
  c.p('This section shows how the requirements are realised. All diagrams were written for this document from the source code; class, interface and method names are the names used in the code. The editable sources (Mermaid `.mmd` files and one generated SVG) are stored with the rendered images in `Documentation/SRS/Diagrams`. The context-level data flow diagram and the system context diagram would show the same content and are therefore merged into one figure; twenty-two diagrams result.');

  c.h2('7.1 System Context Diagram');
  c.p('{{fig:context}} shows RefactorIQ as one system with its human actors and the external systems it uses. It is at the same time the context-level (level 0 boundary) view of the data flows: source code and commands flow in; findings, refactored code and audit information flow out. No arrow leaves the workstation.');
  c.figure('context', 'System context diagram', 'Diagrams/d01-system-context.png', { width: 100, maxHeight: 150 });

  c.h2('7.2 Layered Architecture Diagram');
  c.p('The back end consists of six projects whose references point in one direction only ({{fig:layers}}). `RefactorIQ.Common` is referenced by all and references nothing. `RefactorIQ.WebApi` is the composition root: it is the only project that knows all others, and only in order to register them in the dependency-injection container. {{tbl:layers}} states the responsibility of each project and the references it must not have; the rules are enforced by `LayerDependencyTests` (NFR-017).');
  c.figure('layers', 'Layered architecture and permitted project references', 'Diagrams/d03-layered-architecture.png', { width: 100, maxHeight: 150 });
  c.table('layers', 'Projects, responsibilities and forbidden references', ['Project', 'Responsibility', 'Must not reference'], [
    ['RefactorIQ.Common', 'Entities, enumerations, DTOs, errors with stable codes, options, language-independent analysis contracts', 'Any package, any other project'],
    ['RefactorIQ.Data', 'RefactorDbContext, Fluent API configurations, migrations', 'DataAccess, Business, WebApi, Roslyn'],
    ['RefactorIQ.DataAccess', 'Repository interfaces and implementations, IUnitOfWork', 'Business, WebApi, Roslyn, Npgsql'],
    ['RefactorIQ.Business', 'Use-case services, ILanguageRegistry, IAnalysisRunner, ITokenService, ICurrentUser', 'EF Core, Npgsql, Roslyn, ASP.NET Core, Data'],
    ['RefactorIQ.Languages.CSharp', 'Everything that uses Roslyn: analysis context, detectors, rules, refactoring engine, validator', 'Business, DataAccess, Data, WebApi'],
    ['RefactorIQ.WebApi', 'Controllers, HTTP and authentication plumbing, composition root', '— (contains no business logic)'],
    ['RefactorIQ.Presentation', 'React single-page application; talks to the Web API over HTTP only', 'Not part of the .NET reference graph'],
    ['RefactorIQ.Tests', 'Unit, integration and architecture tests', '— (references all)'],
  ], { widths: [24, 46, 30], boldFirst: true });

  c.h2('7.3 UML Component Diagram');
  c.p('{{fig:components}} shows the run-time components and the interfaces through which they are connected. A controller requires only Business interfaces; a Business service requires repository interfaces, `IUnitOfWork`, `ILanguageRegistry` and `IAnalysisRunner`; the C# language module provides `ILanguageProvider` and is found through the registry, not referenced by the services.');
  c.figure('components', 'UML component diagram', 'Diagrams/d04-component.png', { width: 100, maxHeight: 190 });

  c.h2('7.4 UML Package Diagram');
  c.p('{{fig:packages}} shows the packages (namespaces and folders) inside the projects and their dependencies. Inside `RefactorIQ.Common` the package `Analysis` holds the language-independent contracts; inside `RefactorIQ.Languages.CSharp` the packages `Analysis`, `Detectors`, `Refactoring` and `Refactoring.Safety` separate parsing, detection, transformation and safety checks.');
  c.figure('packages', 'UML package diagram', 'Diagrams/d05-package.png', { width: 100, maxHeight: 190 });

  c.landscape(() => {
    c.h2('7.5 UML Class Diagrams');
    c.p('Three class diagrams cover the back end. {{fig:class-services}} shows controllers, Business interfaces and services; {{fig:class-engine}} the analysis and refactoring engine; {{fig:class-domain}} the domain entities with the persistence classes.');
    c.figure('class-services', 'UML class diagram: controllers, Business services and their abstractions', 'Diagrams/d06-class-backend-services.png', { width: 100, maxHeight: 108 });
    c.p('Each controller depends on exactly one or two service interfaces and only translates HTTP. Services receive their collaborators through the constructor. `OwnedAnalysisReader` is the single place where ownership of an analysis is decided (FR-009); `AnalysisRunner` is the single gate through which every compiler call passes (FR-066).');
    c.pageBreak();
    c.figure('class-engine', 'UML class diagram: analysis and refactoring engine of the C# language module', 'Diagrams/d07-class-analysis-engine.png', { width: 100, maxHeight: 118 });
    c.p(`\`CSharpLanguageProvider\` implements \`ILanguageProvider\` and exposes the analyzer, the refactorer and the validator. \`CSharpCodeAnalyzer\` aggregates ${rules.length} \`ICodeSmellDetector\` objects, \`CSharpRefactoringEngine\` ${fixable.length} \`IRefactoringRule\` objects. A fixable rule derives from \`FixableRuleBase\` (or \`RefactoringRuleBase\`) and is registered once but seen through both interfaces. The image is stored at full resolution in \`Diagrams/d07-class-analysis-engine.svg\` for closer reading.`);
    c.pageBreak();
    c.figure('class-domain', 'UML class diagram: domain entities, DbContext, repositories and unit of work', 'Diagrams/d08-class-domain-persistence.png', { width: 100, maxHeight: 128 });
    c.p('All entities derive from `BaseEntity` (`Id`, `CreatedAtUtc`). `GenericRepository<TEntity>` implements the seven members of `IGenericRepository<TEntity>`; the specific repositories add the queries their aggregate needs. No repository saves: `UnitOfWork.SaveChangesAsync` ends a business operation in one transaction (Section 8.8).');
  });

  c.h2('7.6 UML Sequence Diagrams');
  c.p('Six sequence diagrams show the main interactions. The participants are the real classes; messages are the real method names.');
  const sequences = [
    ['seq-auth', 'UML sequence diagram: registration and authentication', 'd11-seq-registration-authentication', 'Registration and sign-in (UC-01, UC-02). `AuthService` normalises the names with invariant casing, checks uniqueness through `IUserRepository`, hashes the password with `IPasswordHasher<User>`, saves through `IUnitOfWork` and asks `ITokenService` for the token. A failed sign-in is audited and answered with one generic error.'],
    ['seq-analysis', 'UML sequence diagram: code analysis', 'd12-seq-code-analysis', 'Analysis (UC-07). `CodeAnalysisService` validates the submission, resolves the provider through `ILanguageRegistry`, runs the analyzer inside `IAnalysisRunner` and stores the analysis, its findings and suggestions in one transaction.'],
    ['seq-preview', 'UML sequence diagram: refactoring preview', 'd13-seq-refactoring-preview', 'Preview (UC-09). `RefactoringService` loads the analysis through `IOwnedAnalysisReader`, recomputes the result from `OriginalCode`, validates it independently and returns it with the row version and a hash; nothing is stored.'],
    ['seq-apply', 'UML sequence diagram: automatic refactoring', 'd14-seq-automatic-refactoring', 'Apply (UC-10, UC-11). The same computation as the preview, followed by the comparison of version and hash, the update of the analysis, its findings and suggestions, and one `SaveChangesAsync`. A concurrent change is answered with 409 and nothing is written.'],
    ['seq-undo', 'UML sequence diagram: undo', 'd15-seq-undo', 'Undo (UC-12). The suggestions of the last batch return to the state Pending and the refactored code is recomputed from the original code and the remaining applied suggestions.'],
    ['seq-history', 'UML sequence diagram: analysis history', 'd16-seq-analysis-history', 'History (UC-13 to UC-15). `AnalysisHistoryService` returns a page of summaries for the current user; opening or deleting a single analysis passes the ownership check, and a foreign identifier is answered with 404 and audited.'],
  ];
  for (const [id, caption, file, text] of sequences) {
    c.p(text.replace(/^([^.]+\.)/, `{{fig:${id}}}: $1`));
    c.figure(id, caption, `Diagrams/${file}.png`, { width: 100, maxHeight: 190 });
  }

  c.h2('7.7 UML Activity Diagrams');
  c.p('{{fig:act-analysis}} shows the control flow of an analysis with its guard conditions: size, nesting, syntax errors and compilation errors each lead to a different, controlled outcome (FR-017, FR-020, FR-067).');
  c.figure('act-analysis', 'UML activity diagram: code analysis process', 'Diagrams/d17-activity-code-analysis.png', { width: 88, maxHeight: 205 });
  c.p('{{fig:act-refactoring}} shows the refactoring process inside `CSharpRefactoringEngine`: the loop over the candidate fixes with precondition check, rewrite, validation and rollback per step, and the outer loop that repeats passes until nothing changes or the pass limit is reached (FR-042, FR-043, NFR-035).');
  c.figure('act-refactoring', 'UML activity diagram: refactoring process', 'Diagrams/d18-activity-refactoring.png', { width: 88, maxHeight: 205 });

  c.h2('7.8 UML State Machine Diagram');
  c.p('{{fig:state}} shows the life cycle of a stored analysis. The states are derived from the persisted fields `Status`, `SourceStatus`, `RefactoredCode` and `CurrentBatch`; transitions are the operations analyse, apply, undo and delete. An analysis with invalid source accepts no refactoring; an analysis without applied batch accepts no undo (FR-041, FR-047).');
  c.figure('state', 'UML state machine diagram: life cycle of an analysis', 'Diagrams/d19-state-analysis-lifecycle.png', { width: 92, maxHeight: 175 });

  c.h2('7.9 UML Deployment Diagram');
  c.p('{{fig:deployment}} shows the deployment on one workstation: the browser, the Kestrel process that hosts the Web API and serves the built single-page application from `wwwroot`, and the dedicated PostgreSQL cluster on port ' + schema.port + '. Secrets are read from the .NET User Secrets store of the current Windows user. A second, unrelated PostgreSQL cluster of the workstation is never touched by the project scripts.');
  c.figure('deployment', 'UML deployment diagram', 'Diagrams/d09-deployment.png', { width: 100, maxHeight: 165 });

  c.h2('7.10 Data Flow Diagrams');
  c.p('The context-level data flow is {{fig:context}}. {{fig:dfd0}} decomposes the system into its main processes and data stores (level 0). {{fig:dfd1-analysis}} and {{fig:dfd1-refactoring}} decompose the two central processes (level 1).');
  c.figure('dfd0', 'Data flow diagram, level 0', 'Diagrams/d20-dfd-level0.png', { width: 100, maxHeight: 180 });
  c.figure('dfd1-analysis', 'Data flow diagram, level 1: code analysis', 'Diagrams/d21-dfd-level1-analysis.png', { width: 100, maxHeight: 180 });
  c.figure('dfd1-refactoring', 'Data flow diagram, level 1: automatic refactoring', 'Diagrams/d22-dfd-level1-refactoring.png', { width: 100, maxHeight: 180 });

  // ------------------------------------------------------------------------------------------- 8 Database
  const tableNames = ['Users', 'Analyses', 'CodeSmells', 'RefactoringSuggestions', 'AuditLogs'];
  const purpose = {
    Users: ['One row per account.', 'AuthService, DemoAccountSeeder, UserRepository'],
    Analyses: ['One row per analysed source file with its original code, state and refactoring result.', 'CodeAnalysisService, RefactoringService, AnalysisHistoryService, DashboardService, OwnedAnalysisReader, AnalysisRepository'],
    CodeSmells: ['One row per finding of an analysis.', 'CodeAnalysisService, RefactoringService, DashboardService, CodeSmellRepository'],
    RefactoringSuggestions: ['One row per suggestion of a finding: the automatic fix or the manual advice, with its state.', 'CodeAnalysisService, RefactoringService, RefactoringSuggestionRepository'],
    AuditLogs: ['One row per recorded event.', 'AuditLogService, AuditLogRepository'],
  };
  const describe = {
    Users: {
      Id: 'Surrogate key.', CreatedAtUtc: 'Time of registration (UTC).', UserName: 'User name as entered.', NormalizedUserName: 'Upper-case invariant form used for comparison and uniqueness.',
      Email: 'E-mail address as entered.', NormalizedEmail: 'Upper-case invariant form used for uniqueness.', PasswordHash: 'Salted hash produced by PasswordHasher<User>; never returned by the API.',
      Role: 'Role of the account: User or Admin.', IsActive: 'False for a disabled account, which cannot sign in.', IsDemoAccount: 'True for the two seeded demonstration accounts.', LastLoginAtUtc: 'Time of the last successful sign-in (UTC).',
    },
    Analyses: {
      Id: 'Surrogate key.', CreatedAtUtc: 'Time of the analysis (UTC).', UserId: 'Owner of the analysis.', FileName: 'Sanitised file name.', Language: 'Language identifier, e.g. csharp; a new language needs no schema change.',
      OriginalCode: 'Submitted source text; never modified after creation.', RefactoredCode: 'Result of the applied fixes; null while nothing is applied.', SourceHash: 'SHA-256 of the original code.',
      Status: 'Completed or InvalidSource.', SourceStatus: 'Valid, SyntaxErrors or CompilationErrors.', DiagnosticsJson: 'Compiler diagnostics as JSON when the source has errors.', LineCount: 'Number of lines of the original code.',
      DurationMs: 'Duration of the analysis in milliseconds.', CurrentBatch: 'Number of the latest apply operation; 0 when nothing is applied. Used by undo.', CleanupApplied: 'True when "apply all" ran to a fixed point in the current batch.',
      FollowUpFixCount: 'Fixes applied in later passes that have no finding row of their own.', UpdatedAtUtc: 'Time of the last change (UTC).',
    },
    CodeSmells: {
      Id: 'Surrogate key.', CreatedAtUtc: 'Time of creation (UTC).', AnalysisId: 'Analysis to which the finding belongs.', RuleId: 'Rule identifier RF001–RF012.', RuleName: 'English rule name at the time of analysis.',
      Category: 'Redundancy, Complexity or Maintainability.', Severity: 'Info, Low, Medium or High.', Description: 'English message of the finding.', MessageArgsJson: 'Arguments of the message as JSON, used for translation.',
      StartLine: 'First line (1-based).', StartColumn: 'First column (1-based).', EndLine: 'Last line.', EndColumn: 'End column.', SpanStart: 'Character offset in the original code.', SpanLength: 'Length in characters.',
      Snippet: 'Affected source text.', IsAutoFixable: 'True when all safety preconditions of the fix were verified.', NotFixableReason: 'Reason code when a fixable rule withholds its fix.', Status: 'Open or Fixed.',
    },
    RefactoringSuggestions: {
      Id: 'Surrogate key.', CreatedAtUtc: 'Time of creation (UTC).', CodeSmellId: 'Finding to which the suggestion belongs.', Kind: 'Automatic or Manual.', Description: 'English text of the suggestion.',
      OriginalSnippet: 'Code before the fix.', SuggestedSnippet: 'Code after the fix, for automatic suggestions.', AppliedStatus: 'Pending, Applied, Rejected or Advisory.', ValidationStatus: 'NotValidated, Passed, Failed or Unavailable.',
      FailureReason: 'Reason code of a rejected fix.', AppliedBatch: 'Apply operation in which the fix was applied; null when not applied.', AppliedAtUtc: 'Time of application (UTC).',
    },
    AuditLogs: {
      Id: 'Surrogate key.', CreatedAtUtc: 'Time of the event (UTC).', UserId: 'Acting user; null for anonymous events or after the user row is removed.', UserName: 'User name at the time of the event.', Action: 'One of the fourteen values of AuditAction.',
      EntityType: 'Kind of affected object, e.g. Analysis.', EntityId: 'Identifier of the affected object.', Success: 'Outcome of the event.', Message: 'Short fixed text or file name, at most 500 characters; never source code or secrets.',
      IpAddress: 'Remote address of the request.', TraceId: 'Trace identifier that links the event to the application log.',
    },
  };
  const columnCount = tableNames.reduce((sum, name) => sum + schema.tables[name].columns.length, 0);
  const constraintOf = (table, type) => schema.tables[table].constraints.filter((constraint) => constraint.type === type);
  const foreignKeyOf = (table, column) => constraintOf(table, 'f').find((constraint) => constraint.definition.includes(`("${column}")`));
  const target = (constraint) => (/REFERENCES "?([A-Za-z]+)"?\("?([A-Za-z]+)"?\)/.exec(constraint.definition) || []).slice(1, 3).join('.');
  const action = (constraint) => (/ON DELETE ([A-Z ]+)/.exec(constraint.definition) || [, 'NO ACTION'])[1].trim();
  const uniqueColumns = (table) => schema.tables[table].indexes.filter((index) => /UNIQUE/.test(index.definition) && !/_pkey|PK_/.test(index.name));

  c.h1('8 Database Design');
  c.h2('8.1 Database Overview');
  c.p(`RefactorIQ stores its data in the PostgreSQL database \`${schema.database}\` on a dedicated cluster (localhost, port ${schema.port}, ${schema.version}). The schema is created by one EF Core migration (\`${schema.migrations[0].id}\`, product version ${schema.migrations[0].product}) and consists of five application tables with ${columnCount} columns, plus the migration history table of EF Core. Identifiers are \`integer\` identity columns, enumerations are stored as text, times as \`timestamp with time zone\` in UTC, and structured details as \`jsonb\`.`);
  c.note(`**How this section was verified.** The tables of this section were generated from the live catalogue of the database: read-only queries against \`information_schema\` and \`pg_catalog\` (\`Scripts/sql/30-schema-metadata.sql\`) were executed with the run-time role \`${schema.role}\`, and their output is stored in \`Sources/database-schema.txt\`. Screenshots of pgAdmin are **not** included: pgAdmin is a desktop program that would have required entering the database password interactively, which was not done. No pgAdmin image was fabricated; the catalogue queries are the evidence.`);
  c.table('db-tables', 'Tables of the database', ['Table', 'Purpose', 'Columns', 'Used by (back-end components)'], [
    ...tableNames.map((name) => [name, purpose[name][0], String(schema.tables[name].columns.length), purpose[name][1]]),
    ['__EFMigrationsHistory', 'Applied EF Core migrations.', String(schema.tables.__EFMigrationsHistory.columns.length), 'EF Core (DatabaseMigrator, migrator role only)'],
  ], { widths: [22, 34, 9, 35], boldFirst: true });

  c.h2('8.2 Entity Relationship Diagram');
  c.p('{{fig:erd}} shows the five entities and their relationships. A user owns analyses; an analysis contains findings; a finding has suggestions; audit entries optionally refer to a user.');
  c.figure('erd', 'Entity relationship diagram', 'Diagrams/d10-er-diagram.png', { width: 86, maxHeight: 205 });

  c.h2('8.3 Relational Database Schema');
  c.p('In the notation below, primary keys are underlined by the prefix PK and foreign keys carry the prefix FK with their target.');
  c.code(tableNames.map((name) => `${name}(${schema.tables[name].columns.map((column) => {
    const foreign = foreignKeyOf(name, column.column);
    return column.column === 'Id' ? 'PK Id' : foreign ? `FK ${column.column} -> ${target(foreign)}` : column.column;
  }).join(', ')})`).join('\n\n'));

  c.h2('8.4 Data Dictionary');
  c.p('{{tbl:dd-users}} to {{tbl:dd-auditlogs}} describe every column. Data type, nullability, identity and constraints are the values reported by the database catalogue. No column has a default value in the database: defaults are assigned by the entity classes, and `Id` values are generated by identity columns. The column `xmin` used as concurrency token of `Analyses` is a system column of PostgreSQL and therefore not part of the table definition.');
  c.landscape(() => {
    for (const name of tableNames) {
      const unique = uniqueColumns(name);
      c.table(`dd-${name.toLowerCase()}`, `Data dictionary of table ${name}`, ['Column Name', 'Data Type', 'Primary Key', 'Foreign Key', 'Nullable', 'Default Value', 'Constraints', 'Description'], schema.tables[name].columns.map((column) => {
        const foreign = foreignKeyOf(name, column.column);
        const constraints = [];
        if (column.identity) constraints.push('IDENTITY');
        if (!column.nullable) constraints.push('NOT NULL');
        for (const index of unique) if (index.definition.includes(`"${column.column}"`)) constraints.push(/,/.test(index.definition.split('(').pop()) ? 'part of UNIQUE' : 'UNIQUE');
        for (const check of constraintOf(name, 'c')) if (check.definition.includes(`"${column.column}"`)) constraints.push(`CHECK (${check.name})`);
        if (foreign) constraints.push(`ON DELETE ${action(foreign)}`);
        if (!describe[name][column.column]) c.fail(`No description for ${name}.${column.column}.`);
        return [column.column, column.type, column.column === 'Id' ? 'Yes' : 'No', foreign ? target(foreign) : '—', column.nullable ? 'Yes' : 'No', column.identity ? 'identity' : 'none', constraints.join(', ') || '—', describe[name][column.column] || ''];
      }), { widths: [15, 14, 6, 9, 6, 7, 15, 28], size: 8, mono: [0] });
    }
  });

  c.h2('8.5 Primary and Foreign Keys');
  c.table('db-keys', 'Primary and foreign keys', ['Table', 'Constraint', 'Type', 'Definition'], tableNames.flatMap((name) => [
    ...constraintOf(name, 'p').map((constraint) => [name, constraint.name, 'Primary key', constraint.definition]),
    ...constraintOf(name, 'f').map((constraint) => [name, constraint.name, 'Foreign key', constraint.definition]),
  ]), { widths: [18, 34, 12, 36], size: 8.5, mono: [1] });

  c.h2('8.6 Relationships and Cardinalities');
  c.table('db-relations', 'Relationships and cardinalities', ['Relationship', 'Cardinality', 'Foreign key', 'On delete', 'Meaning'], [
    ['User — Analysis', '1 : 0..*', 'Analyses.UserId', action(foreignKeyOf('Analyses', 'UserId')), 'A user owns any number of analyses; a user with analyses cannot be removed.'],
    ['Analysis — CodeSmell', '1 : 0..*', 'CodeSmells.AnalysisId', action(foreignKeyOf('CodeSmells', 'AnalysisId')), 'Findings exist only inside their analysis and are removed with it.'],
    ['CodeSmell — RefactoringSuggestion', '1 : 0..*', 'RefactoringSuggestions.CodeSmellId', action(foreignKeyOf('RefactoringSuggestions', 'CodeSmellId')), 'Suggestions are removed with their finding. The application creates one suggestion per finding.'],
    ['User — AuditLog', '0..1 : 0..*', 'AuditLogs.UserId', action(foreignKeyOf('AuditLogs', 'UserId')), 'An audit entry may have no user (anonymous event) and survives the removal of its user.'],
  ], { widths: [22, 11, 22, 11, 34] });

  c.h2('8.7 Database Constraints');
  c.p('Besides keys and NOT NULL constraints the database enforces the following rules declaratively (NFR-027).');
  c.table('db-constraints', 'Check constraints and indexes', ['Table', 'Name', 'Kind', 'Definition / purpose'], tableNames.flatMap((name) => [
    ...constraintOf(name, 'c').map((constraint) => [name, constraint.name, 'CHECK', constraint.definition.replace(/::character varying|::text(\[\])?/g, '')]),
    ...schema.tables[name].indexes.filter((index) => !/^PK_/.test(index.name)).map((index) => [name, index.name, /UNIQUE/.test(index.definition) ? 'Unique index' : 'Index', index.definition.replace(/^CREATE (UNIQUE )?INDEX "?[A-Za-z_]+"? ON public\."?[A-Za-z]+"? USING /, '')]),
  ]), { widths: [18, 40, 12, 30], size: 8.5, mono: [1] });
  c.p('The unique index on `CodeSmells (AnalysisId, RuleId, SpanStart, SpanLength)` guarantees that the same finding is not stored twice for an analysis; the unique indexes on the normalised user name and e-mail address implement FR-002; the index on `Analyses (UserId, CreatedAtUtc)` supports the history query of FR-048.');

  c.h2('8.8 Transaction Management');
  c.ul([
    '**One business operation, one transaction.** Repositories never call `SaveChanges`. A service changes any number of entities and calls `IUnitOfWork.SaveChangesAsync` once; EF Core executes the changes in one database transaction (NFR-012).',
    '**Optimistic concurrency.** `Analyses` uses the PostgreSQL system column `xmin` as row version. Apply, undo and delete send the version the client has seen; when the row has changed, `UnitOfWork` translates the EF Core concurrency exception into a domain error and the API answers 409 `concurrency.conflict` (FR-064).',
    '**Preview consistency.** Apply additionally compares a hash of the recomputed result with the hash of the preview; a difference is answered with 409 `refactoring.stale_preview` (FR-065).',
    '**Uniqueness races.** A violated unique index on user name or e-mail address is translated by `UnitOfWork` into the same conflict error as the preceding check (FR-002).',
    '**Audit writes.** An audit entry is written by `AuditLogService` with its own save, so that a failed business transaction can still be recorded; a failure of the audit write is logged and does not fail the request (FR-057).',
  ]);

  c.h2('8.9 Database Security');
  c.table('db-roles', 'Database roles', ['Role', 'Used by', 'Privileges'], [
    ['refactoriq_migrator', 'Migrations only (`--migrate` mode of the API, started by the scripts)', `Owner of the schema and of all tables of \`${schema.database}\`; no superuser`],
    [schema.role, 'The running application', `${[...new Set(Object.values(schema.privileges).flatMap((value) => value.split(/,\s*/)))].sort().join(', ')} on the application tables; no DDL (verified by DatabaseRoleTests)`],
    ['refactoriq_test', 'Integration tests', 'Owner of the separate database `refactoriq_test` only; cannot connect to the application database'],
  ], { widths: [22, 38, 40], boldFirst: true });
  c.ul([
    `The cluster listens on \`localhost\` only and accepts password authentication with \`scram-sha-256\`; the port is ${schema.port}.`,
    'Passwords of the roles are generated by `Scripts/Setup.ps1` and stored only in .NET User Secrets; no connection string is contained in the repository (NFR-006).',
    'The application never connects as a superuser and cannot change the schema; at start-up it only checks whether migrations are pending and stops with a clear message if so (NFR-008).',
    'Test and reset scripts verify the name of the database before any destructive statement.',
    'Password hashes are stored only in `Users.PasswordHash` and never leave the Business layer (FR-003).',
  ]);

  // ------------------------------------------------------------------------------------------- 9 Roslyn
  const mechanism = {
    RF001: ['Syntax + semantic', '`BinaryExpressionSyntax` of kind `EqualsExpression` / `NotEqualsExpression` with a `true`/`false` literal; operand type, conversion and operator symbol from `SemanticModel` (`GetTypeInfo`, `GetSymbolInfo`).'],
    RF002: ['Syntax + semantic', '`IfStatementSyntax` whose two branches are `ReturnStatementSyntax` with boolean literals; type of the condition and of the enclosing return from `GetTypeInfo`.'],
    RF003: ['Syntax + semantic', 'Chains of `PrefixUnaryExpressionSyntax` of kind `LogicalNotExpression`, parentheses included; operator symbol must be the built-in one.'],
    RF004: ['Syntax', 'Members with a body; tokens are mapped to lines with `GetLineSpan`; lines that hold only braces or comments are not counted.'],
    RF005: ['Syntax', 'Parameter lists of `MethodDeclarationSyntax`, `ConstructorDeclarationSyntax`, `LocalFunctionStatementSyntax` and `DelegateDeclarationSyntax`.'],
    RF006: ['Syntax', 'Numeric `LiteralExpressionSyntax` (with unary minus); the syntactic context decides the exemptions (constants, enum members, attributes, default parameter values, initializers).'],
    RF007: ['Syntax', 'Nesting of `if`, loops, `switch` and `try` statements counted along the ancestors inside one member or local function.'],
    RF008: ['Syntax + semantic', '`LocalDeclarationStatementSyntax` / `VariableDeclaratorSyntax`; the declared symbol is compared with the symbol of every `IdentifierNameSyntax` in the enclosing member (`GetSymbolInfo`).'],
    RF009: ['Syntax + control flow', '`IfStatementSyntax` with `else`; the compiler’s control-flow analysis decides whether the end of the if-branch is reachable; names declared in the else block are checked for collisions.'],
    RF010: ['Syntax + semantic', '`CastExpressionSyntax`; `GetTypeInfo` of the operand and of the cast: the cast is redundant only when the operand already has exactly the target type.'],
    RF011: ['Compiler diagnostic', '`UsingDirectiveSyntax` reported by the compiler with the hidden diagnostic CS8019, evaluated on the file compiled on its own, without implicit global usings.'],
    RF012: ['Syntax', '`ParenthesizedExpressionSyntax` in positions where the grammar never needs it (for example the whole right-hand side of an assignment, a `return` value, an argument).'],
  };
  const refused = {
    RF001: 'Operand of type `bool?` or `dynamic`; user-defined `==` / `!=` operator; implicit or user-defined conversion; expression inside an expression tree or LINQ query; argument captured by `[CallerArgumentExpression]`; comment or preprocessor directive inside the expression.',
    RF002: 'Condition that is not exactly `bool` (nullable, dynamic, converted, user-defined `true`/`false` operators); enclosing member that does not return `bool`; comment or directive inside the statement; `[CallerArgumentExpression]` context.',
    RF003: 'User-defined `!` operator; operand not exactly `bool`; expression tree; `[CallerArgumentExpression]` context; comment or directive inside the expression.',
    RF008: 'Initializer with a possible side effect (call, object creation, assignment, increment, `await`); `using` declaration (resource lifetime); declaration that is the only statement of an embedded statement; comment or directive attached to the declaration.',
    RF009: 'The `if` is not directly inside a block or switch section; a name declared in the else block also occurs elsewhere in the member; `using` declaration in the else block; comment or directive attached to `else` or its braces.',
    RF010: 'The cast changes the type, the value or overload resolution (numeric conversion, nullable, `dynamic`, user-defined conversion, boxing to an interface or `object`); expression tree; `[CallerArgumentExpression]` context; comment or directive inside the cast.',
    RF011: '`global using` directive (affects other files); directive with a comment or inside a preprocessor region; namespace used only through implicit global usings is never reported at all.',
    RF012: 'Parentheses that the grammar may need or that carry a comment or directive; expression tree; `[CallerArgumentExpression]` context.',
  };
  for (const rule of rules) if (!mechanism[rule.id] || (rule.autoFix && !refused[rule.id])) c.fail(`Section 9 lacks text for ${rule.id}.`);

  c.h1('9 Code Analysis and Refactoring Model');
  c.h2('9.1 Microsoft Roslyn Overview');
  c.p(
    `RefactorIQ analyses C# with the .NET Compiler Platform, known as Roslyn (package \`Microsoft.CodeAnalysis.CSharp\` ${facts.packages['Microsoft.CodeAnalysis.CSharp']}). Roslyn is the compiler of C# offered as a library: it exposes the immutable syntax tree of a source text, the compilation that binds the tree to symbols and types, and the diagnostics of the compiler. RefactorIQ uses these three services and nothing else of the platform: no workspace, no formatter, no code generation.`,
    'For every analysis `CSharpAnalysisContextFactory` builds one `CSharpAnalysisContext` that holds the syntax tree, the compilation and the semantic model, and shares it among all detectors (NFR-003). The context is rebuilt whenever the text changes; nodes or positions of an older tree are never reused. All calls into Roslyn run on a thread with an enlarged stack (`LargeStackRunner`) and only after `SourceNestingGuard` has accepted the text, because the parser is recursive and cannot be cancelled while it descends (FR-067).');
  c.h2('9.2 Syntax Tree');
  c.p('The syntax tree represents the source text completely: every token, and as *trivia* every blank, line break, comment and preprocessor directive. Parsing a text and writing the tree back yields the identical text. RefactorIQ relies on this property in three ways. Detectors match typed nodes such as `IfStatementSyntax` instead of text patterns, so that code in strings or comments can never produce a finding. Fixes replace or remove single nodes and carry the surrounding trivia over, so that the rest of the file stays unchanged byte for byte (FR-039). After each rewrite the new text is parsed again and compared structurally with the intended tree; a difference — for example parentheses that would have been required by operator precedence — causes the step to be rolled back (FR-043).');
  c.h2('9.3 Semantic Model');
  c.p('The semantic model answers questions the syntax cannot: the type of an expression, the conversion applied to it, the symbol a name or operator refers to, and whether a statement can complete normally. These answers decide whether a fix is safe. `x == true` may be rewritten to `x` only when `x` has exactly the type `bool`; for `bool?` the two expressions have different types, and for a user-defined operator the comparison is a method call. The preconditions of every fixable rule are therefore evaluated on the semantic model (FR-042), and `SemanticSafetyVerifier` captures a snapshot of the affected expression before the rewrite — its type, its converted type and the ordered list of invoked members — and compares it with the snapshot taken from a fresh semantic model after the rewrite.');
  c.h2('9.4 Compilation Validation');
  c.p('Validation uses the diagnostics of the compiler only (`GetDiagnostics`). The system never calls `Emit`, never loads an assembly produced from submitted code and never executes it (NFR-007); the architecture test `SourceRuleTests.Production_code_never_executes_or_emits_code` scans the production code for these calls. A refactored text is valid when it has no syntax error and no compilation error that the original did not have. `CSharpCodeValidator` implements the language-independent interface `ICodeValidator` and is used a second time by `RefactoringService`, independently of the engine, on the final text before it is stored (FR-044).');
  c.note('**Limit of the claim.** A successful compilation is not a proof of behavioural equivalence. RefactorIQ does not claim that original and refactored code behave identically. The claim is that every applied fix is **precondition-checked, semantically compared and compiler-validated**; the same wording is used in the user interface (Section 10.5).');

  c.landscape(() => {
    c.h2('9.5 Code Smell Detection Rules');
    c.p(`The catalogue contains ${rules.length} rules. {{tbl:rule-catalog}} is generated from the \`RuleDescriptor\` objects of the rule classes; {{tbl:rule-detection}} states the detection criterion and the Roslyn mechanism of each rule. Thresholds are read from \`AnalysisOptions\` (FR-027).`);
    c.table('rule-catalog', 'Rule catalogue', ['Rule ID', 'Rule Name', 'Category', 'Severity', 'Detection', 'Automatic Fix', 'Safety Conditions', 'Related Test'], rules.map((rule) => [
      rule.id, rule.name, rule.category, rule.severity, mechanism[rule.id][0], rule.autoFix ? 'Yes' : 'No',
      rule.autoFix ? `${rule.safety.length} conditions, see Section 9.6` : 'Not applicable (no code change)', rule.testClass,
    ]), { widths: [7, 20, 12, 8, 14, 8, 15, 16], size: 8.5 });
    c.table('rule-detection', 'Detection criteria and analysis mechanism', ['Rule', 'Description', 'Detection criterion', 'Roslyn mechanism', 'Implementing class'], rules.map((rule) => [
      rule.id, rule.description, rule.detection, mechanism[rule.id][1], rule.className,
    ]), { widths: [6, 22, 28, 30, 14], size: 8.5 });
  });

  c.h2('9.6 Automatic Refactoring Rules');
  c.p(`An automatic fix exists for ${fixable.length} rules. For each of them the following pages state when the fix is applicable, which conditions must be verified, which occurrences are reported but left unchanged, and an example taken from the rule descriptor. The expected result of an applied fix is in every case: the stated code is replaced or removed, everything else in the file is unchanged, and the result passes the validation of Section 9.7. Rules RF004–RF007 are detection-only: their suggestions describe a manual refactoring (FR-032).`);
  for (const rule of fixable) {
    c.h3(`${rule.id} ${rule.name}`);
    c.p(`**Purpose.** ${rule.description} ${rule.rationale}`, `**Transformation.** ${rule.suggestion}`, `**Analysis method.** ${mechanism[rule.id][1]}`, '**Applicability — every condition must hold:**');
    c.ul(rule.safety);
    c.p(`**Reported but not fixed.** ${refused[rule.id]}`, '**Example (before / after):**');
    c.table(`ex-${rule.id.toLowerCase()}`, `${rule.id} — example of the transformation`, ['Before', 'After'], [[{ v: rule.before, mono: true }, { v: rule.after, mono: true }]], { widths: [50, 50], size: 8.5 });
    c.p(`**Implementation and tests.** Class \`${rule.className}\` (\`${rule.file}\`); test class \`${rule.testClass}\`.`);
  }

  c.h2('9.7 Semantic Safety Mechanisms');
  c.p('Safety is established in layers. A fix must pass all of them; a failure in any layer leaves the code unchanged and is reported with a reason code (FR-031, FR-045).');
  c.table('safety-layers', 'Safety mechanisms of the refactoring engine', ['Layer', 'Mechanism', 'Implemented in', 'Failure result'], [
    ['1. Source gate', 'No detection for source with syntax errors; detection only, without fixes, for source with compilation errors.', 'CSharpCodeAnalyzer, CSharpRefactoringEngine', 'SourceHasSyntaxErrors, SourceHasCompilationErrors'],
    ['2. Preconditions', 'Rule-specific conditions on the semantic model, re-evaluated on a fresh model immediately before each step.', 'Evaluate() of each rule; BooleanExpressions, SyntaxGuards', 'Rule-specific reason, NoLongerApplicable, TargetNotFound'],
    ['3. Structural round trip', 'The rewritten text is parsed again and must be structurally equal to the intended tree.', 'CSharpRefactoringEngine', 'StructuralValidationFailed'],
    ['4. Semantic comparison', 'Type, converted type and ordered list of invoked members of the affected code before and after the rewrite must match.', 'SemanticSafetyVerifier (SemanticSnapshot)', 'SemanticMismatch'],
    ['5. Compiler validation', 'The step must not introduce a compilation error.', 'CSharpRefactoringEngine', 'CompilationValidationFailed'],
    ['6. Rollback', 'A failed step is discarded; the engine continues from the last valid text.', 'CSharpRefactoringEngine', 'Fix reported as Rejected'],
    ['7. Independent final validation', 'The final text is validated again through ICodeValidator before it is stored.', 'RefactoringService, CSharpCodeValidator', 'Nothing stored; ValidationFailed audited'],
    ['8. Recomputation', 'Results are always computed from the stored original code; positions or code sent by the client are not trusted.', 'RefactoringService', 'Stale requests answered with 409'],
  ], { widths: [17, 39, 24, 20] });
  c.p('A removal cannot be covered by the semantic comparison of layer 4, because nothing remains to compare. For the rules that remove code (RF008, RF011) the preconditions of the rule itself must therefore prove that the removed code has no effect — for example that an initializer contains no call, assignment or object creation. {{tbl:safety-cases}} lists the special cases of C# that are handled and regression-tested.');
  c.table('safety-cases', 'Special cases handled by the safety preconditions', ['Case', 'Why a naive fix would be wrong', 'Handling', 'Reason code'], [
    ['Nullable operand (`bool?`)', '`x == true` has type `bool`, `x` has type `bool?`; null would be treated differently.', 'Reported, not fixed', 'NullableOperand'],
    ['`dynamic` operand', 'The operation is bound at run time.', 'Reported, not fixed', 'DynamicOperand'],
    ['User-defined operator', 'The operator is a method call with arbitrary behaviour.', 'Reported, not fixed', 'UserDefinedOperator'],
    ['Implicit or user-defined conversion', 'Removing the comparison or cast removes the conversion.', 'Reported, not fixed', 'ImplicitConversion, CastChangesMeaning'],
    ['Expression tree / LINQ query', 'The shape of the expression is data that a provider may inspect.', 'Reported, not fixed', 'InsideExpressionTree'],
    ['`[CallerArgumentExpression]`', 'The source text of the argument is observable by the callee.', 'Reported, not fixed', 'CallerArgumentExpression'],
    ['Comment or preprocessor directive inside the code', 'The rewrite would delete or misplace it.', 'Reported, not fixed', 'ContainsCommentOrDirective'],
    ['Operator precedence', 'A negated or unwrapped expression may bind differently.', 'Parentheses are added where needed; round trip of layer 3', 'StructuralValidationFailed'],
    ['Side effect in removed code', 'Removing an initializer would remove a call.', 'Reported, not fixed', 'InitializerHasSideEffects'],
    ['Resource lifetime', 'Moving or removing a `using` declaration changes when Dispose runs.', 'Reported, not fixed', 'ResourceLifetime'],
    ['Name collision after unfolding', 'Statements moved out of an else block may clash with other names.', 'Reported, not fixed', 'NameConflictInScope'],
    ['Embedded statement', 'The statement has no enclosing block to receive or lose statements.', 'Reported, not fixed', 'NeedsEnclosingBlock'],
    ['Effect on other files', 'A `global using` is visible to files the analysis cannot see.', 'Reported, not fixed', 'AffectsOtherFiles'],
    ['Overload resolution', 'A changed argument type could select another overload.', 'Compared in layer 4', 'SemanticMismatch'],
  ], { widths: [22, 34, 24, 20], size: 9 });

  c.h2('9.8 Refactoring Workflow');
  c.p('The workflow of `CSharpRefactoringEngine.Refactor` is shown as an activity diagram in {{fig:act-refactoring}}. In words:');
  c.ol([
    'Build the analysis context of the original code. If the source has syntax or compilation errors, return it unchanged with the reason.',
    'Collect the fixable findings in the deterministic order (position, length, rule identifier), restricted to the selection when single fixes were requested.',
    'For each finding: locate its node in the current tree; re-evaluate the preconditions on the current semantic model; ask the rule for its `CodeEdit` (`Substitute`, `SubstituteKeeping`, `Unfold` or `Remove`); apply the edit; validate the step (layers 3 to 5 of {{tbl:safety-layers}}); keep the new text or roll the step back and record the reason.',
    'In "apply all" mode, analyse the new text again and repeat while a pass applied at least one fix, up to ' + 'ten passes (NFR-035). Fixes may enable further fixes, for example a removed else that makes parentheses redundant.',
    'Return the final text, the list of applied and rejected fixes with their pass number, and the validation report.',
  ]);
  c.p('Because the engine runs to a fixed point, applying the operation to its own result changes nothing: `Refactor(Refactor(x)) = Refactor(x)` (NFR-034). Because candidates are ordered and no clock, random value or unordered collection is used, the same input always yields the same output (NFR-033).');

  c.h2('9.9 Unsupported and Unsafe Refactoring Cases');
  c.table('unsupported', 'Cases in which no automatic refactoring is performed', ['Case', 'Behaviour of the system'], [
    ['Source with syntax errors', 'No detection; the analysis is stored as InvalidSource with the compiler diagnostics ({{fig:shot-19}}).'],
    ['Source with compilation errors (including missing external libraries)', 'Detection runs; all fixes are withheld with the reason SourceHasCompilationErrors.'],
    ['Rules RF004–RF007', 'Detection and manual advice only. Extracting methods, introducing parameter objects or naming constants requires design decisions that the system does not take.'],
    ['Occurrences that fail a precondition', 'Reported with the reason code; see {{tbl:safety-cases}} and {{fig:shot-18}}.'],
    ['Steps that fail validation', 'Rolled back and reported as Rejected with the reason.'],
    ['Several files, projects, solutions', 'Not supported (Section 2.9).'],
    ['Source that is too large, too deeply nested or too slow to analyse', 'Rejected with 413, 422 or 408 before or during analysis (Section 5.12).'],
    ['Reformatting, renaming, reordering of members', 'Not performed; the system never applies a formatter.'],
  ], { widths: [36, 64] });
};
