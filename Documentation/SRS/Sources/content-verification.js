// Sections 10 - 15 and the appendices of the RefactorIQ SRS: screenshots, engineering principles,
// verification and validation, future work, conclusion, references, appendices.
'use strict';

module.exports = function verificationSections(c, facts) {
  const { requirements, useCases, rules, evidence, e2eTitles, schema } = c;
  const { fixable } = facts;
  const all = [...requirements.functional, ...requirements.nonFunctional];

  // ------------------------------------------------------------------------------------------- 10 Screenshots
  const shots = [
    ['10.1 Authentication Screens', 'Guests see only the sign-in and registration pages. Password fields are empty in both screenshots; no credential is shown.', [
      ['01', '01-login', 'Sign-in page', 'The sign-in form with user name and password fields, the link to registration and the language switch in the header.', 'A guest authenticates; after success the requested page or the dashboard opens.', 'FR-006, FR-059', 'UC-02, UC-04'],
      ['02', '02-register', 'Registration page', 'The registration form with user name, e-mail address and password.', 'A guest creates an account with the role User and is signed in immediately.', 'FR-001, FR-002', 'UC-01'],
    ]],
    ['10.2 Dashboard', 'The dashboard is the start page. All numbers are computed from the stored analyses of the signed-in user.', [
      ['03', '03-dashboard-empty', 'Dashboard of a new user (empty state)', 'A newly registered account without analyses: all counters are zero and the lists show an explanatory empty state.', 'Empty states instead of empty tables; the button New analysis leads to the analyzer.', 'FR-013, FR-063', 'UC-05'],
      ['25', '25-dashboard', 'Dashboard with statistics', 'After three analyses: 3 analyses, 24 findings, 13 auto-fixable, 13 applied; distribution by severity and by rule; the recent analyses.', 'Personal statistics and navigation to the history.', 'FR-012, FR-013', 'UC-05'],
    ]],
    ['10.3 Code Analyzer', 'The analyzer page holds the toolbar (language, file name, samples, upload, new analysis, analyze) and the code editor.', [
      ['04', '04-analyzer-empty', 'Analyzer before any input', 'The empty editor with the toolbar. C# is the only language offered.', 'Starting point of a submission.', 'FR-014, FR-018', 'UC-06'],
      ['05', '05-analyzer-source-input', 'Source code in the editor', 'The built-in sample CombinedSmellsExample loaded into the Monaco editor with syntax highlighting.', 'Entering or loading source code; samples are delivered by the API.', 'FR-014, FR-016', 'UC-06'],
      ['06', '06-analyzer-file-upload', 'Uploaded source file', 'The file AdvancedRefactoringExample.cs after it was chosen with Upload .cs; its name is taken over as file name.', 'A .cs file is read in the browser as UTF-8 text; other file types are refused.', 'FR-015', 'UC-06'],
    ]],
    ['10.4 Analysis Results', 'After Analyze the page shows the stored analysis: summary, findings and the editor with markers.', [
      ['07', '07-analysis-results', 'Analysis result with summary', 'Result for AdvancedRefactoringExample.cs: 16 findings, 13 auto-fixable, source status Valid, duration and line count.', 'The code was parsed and compiled without being executed; the analysis is stored.', 'FR-019, FR-020, FR-021, FR-022', 'UC-07'],
      ['08', '08-findings-and-editor-markers', 'Findings list and editor markers', 'The list of findings with rule, severity and position next to the editor, in which the affected ranges are marked.', 'Filtering and sorting of findings; selecting a finding moves the editor to its position.', 'FR-026, FR-028, FR-029', 'UC-08'],
      ['09', '09-suggestion-details', 'Details of a finding with its suggestion', 'One expanded finding: message, code before and after, and the state of its automatic fix.', 'Every finding carries a suggestion; an automatic one shows the proposed code.', 'FR-030', 'UC-08'],
      ['10', '10-unsafe-fix-reason', 'Finding whose automatic fix is withheld', 'An RF008 finding for the variable `started`: the label "No automatic fix", the reason and the manual advice.', 'A fixable rule that cannot verify its preconditions explains why and changes nothing.', 'FR-031, FR-032', 'UC-08'],
      ['18', '18-unsafe-refactoring-refused', 'Sample with unsafe occurrences only', 'UnsafeRefactoringExample: 8 findings, 0 auto-fixable; each finding shows its reason, for example a nullable or dynamic operand.', 'Precondition checks on the semantic model; no fix is offered.', 'FR-031, FR-042', 'UC-08'],
      ['19', '19-invalid-source', 'Source with syntax errors', 'InvalidSyntaxExample: status Invalid source with the compiler diagnostics CS1002 and CS1026; no findings and no refactoring controls.', 'Source that cannot be parsed is classified, stored and not analysed further.', 'FR-020, FR-041', 'UC-07'],
    ]],
    ['10.5 Refactoring Preview', 'The preview shows what would change. Nothing is stored until the user applies the fixes.', [
      ['11', '11-refactoring-preview', 'Preview of all safe fixes', 'Summary of the preview (13 fixes, 0 rejected, 1 pass, fixed point reached) above the difference view of original and proposed code.', 'Computation of the result on the server without storing it.', 'FR-033, FR-035', 'UC-09'],
      ['12', '12-preview-validation', 'Fix list and validation panel', 'The list of fixes and the validation panel: syntax, compilation and semantic comparison passed, with the note that a passed check is not a proof of behavioural equivalence.', 'The validation result shown is the one produced by the back end.', 'FR-043, FR-044, FR-045', 'UC-09, UC-11'],
    ]],
    ['10.6 Refactoring Results', 'After applying, the analyzer shows original and refactored code and the outcome of each fix.', [
      ['13', '13-refactoring-applied', 'Applied refactoring', 'Result of Apply all safe fixes: 13 applied, 0 rejected, validations Passed, original and refactored code side by side.', 'Fixes are applied in one transaction and recorded per finding.', 'FR-036, FR-040', 'UC-10'],
      ['14', '14-original-and-refactored', 'Original and refactored code side by side', 'The two read-only editors. Lines that were not affected are identical, including comments and blank lines.', 'The original is kept unchanged; layout is preserved.', 'FR-038, FR-039', 'UC-10'],
      ['15', '15-diff-view', 'Difference view of the applied changes', 'The same analysis in the Diff mode: removed and added lines are highlighted.', 'Inspection of the applied changes.', 'FR-035', 'UC-10'],
      ['16', '16-second-apply-no-changes', 'Second apply without changes', 'Applying all fixes again produces the message "No changes — already refactored".', 'Idempotence of the operation.', 'FR-036, NFR-034', 'UC-10'],
      ['17', '17-undo', 'Undo of the last refactoring', 'After Undo: the message "The last refactoring was undone"; the findings are open again and the validations show "Not run".', 'The last apply operation is taken back; the original code was never changed.', 'FR-046', 'UC-12'],
    ]],
    ['10.7 Analysis History', 'Every analysis of the user is kept until the user deletes it.', [
      ['20', '20-history', 'Analysis history', 'The history with three analyses, the search field and the paging controls.', 'Paged and searchable list; open and delete.', 'FR-048, FR-050', 'UC-13, UC-15'],
      ['21', '21-saved-analysis', 'Reopened stored analysis', 'An analysis opened from the history with its findings, applied fixes and the buttons Download original, Download refactored and Delete analysis.', 'A stored analysis is restored completely; both versions can be downloaded.', 'FR-049, FR-051, FR-052', 'UC-14, UC-16'],
    ]],
    ['10.8 Rule Catalog', 'The rule catalogue is generated from the rules registered in the back end.', [
      ['22', '22-rule-catalog', 'Rule catalogue', 'The catalogue with the filter All rules (12), Automatic fix (8), Suggestion only (4) and the card of RF001.', 'Rule descriptions, detection criteria, safety conditions and examples.', 'FR-053, FR-054', 'UC-17'],
      ['23', '23-rule-automatic-fix', 'Rule with automatic fix (RF009)', 'The card of Redundant Else: rationale, detection criterion, six safety conditions and the before/after example.', 'Documentation of a fixable rule.', 'FR-023, FR-053', 'UC-17'],
      ['24', '24-rule-detection-only', 'Detection-only rule (RF004)', 'The card of Long Method: detection criterion with its threshold and the statement that no automatic fix is available.', 'Documentation of a rule with manual advice.', 'FR-024, FR-032', 'UC-17'],
    ]],
    ['10.9 Administrator Interface', 'The administrator sees one additional page, the audit log. Other users are refused by the API and by the interface.', [
      ['29', '29-admin-audit-log', 'Audit log', 'The audit log of the test database with sign-in, analysis and refactoring events: time, user, action, entity, result, message and address. Messages contain file names and counts only.', 'Review of recorded events with filters for action and user name.', 'FR-055, FR-057, FR-058', 'UC-18'],
      ['28', '28-access-denied', 'Access denied for a non-administrator', 'A registered user who opens the address of the audit log sees "Access denied"; the navigation does not offer the page.', 'Role-based authorization.', 'FR-008, FR-056', 'UC-18'],
    ]],
    ['10.10 Turkish and English Interfaces', 'All previous screenshots show the English interface. The same pages in Turkish:', [
      ['26', '26-dashboard-tr', 'Dashboard in Turkish', 'The dashboard of {{fig:shot-25}} after switching to TR: navigation, headings, labels and date format are Turkish.', 'Language selection, remembered in the browser.', 'FR-059', 'UC-04'],
      ['27', '27-rule-catalog-tr', 'Rule catalogue in Turkish', 'Rule names, descriptions and safety conditions translated by rule identifier; code examples are unchanged.', 'Translation of back-end content through stable identifiers.', 'FR-060', 'UC-04, UC-17'],
    ]],
    ['10.11 Swagger API Interface', 'The API describes itself with an OpenAPI document.', [
      ['30', '30-swagger', 'Swagger UI', 'The Swagger UI of the RefactorIQ API (OAS 3.0) with the endpoint groups and the Authorize button. No token is entered.', 'Interactive API description.', 'FR-068', '—'],
    ]],
  ];
  const shotCount = shots.reduce((sum, group) => sum + group[2].length, 0);

  c.h1('10 User Interface and Application Screenshots');
  c.p(`This section documents the user interface with ${shotCount} screenshots of the running application. They were captured automatically with Playwright (\`RefactorIQ.Presentation/e2e/screenshots/srs.shots.ts\`) from the Release build of the application connected to the isolated test database, at 1440 × 900 pixels with a device scale factor of 2. The accounts in the images are throw-away accounts created for the capture (names of the form \`student_…\`) and the seeded administrator account of the test database; no password, token or other secret is visible. No image was edited, mocked up or generated.`);
  for (const [heading, intro, figures] of shots) {
    c.h2(heading);
    c.p(intro);
    for (const [number, file, caption, description, functionality, frs, ucs] of figures) {
      c.figure(`shot-${number}`, caption, `Screenshots/${file}.png`, { width: 100, maxHeight: 105, frame: true });
      c.info([
        ['Screen description', description],
        ['Demonstrated functionality', functionality],
        ['Related requirements', frs, 'Related use cases', ucs],
      ]);
    }
  }

  // ------------------------------------------------------------------------------------------- 11 Principles
  c.h1('11 Software Engineering Principles');
  c.p('This section relates the code to the principles taught in the course. Every statement names the class and file in which the principle can be seen and the test that guards it. The emphasis is on the back end.');
  c.h2('11.1 Object-Oriented Programming');
  c.table('oop', 'Object-oriented concepts in the code', ['Concept', 'Where it is used', 'Source file'], [
    ['Abstraction', 'The Business layer analyses code through `ICodeAnalyzer`, `ICodeRefactorer` and `ICodeValidator` without knowing that a compiler exists.', 'RefactorIQ.Common/Analysis/Contracts.cs'],
    ['Encapsulation', '`LanguageRegistry` hides its dictionary; `OwnedAnalysisReader` hides the ownership rule; `CSharpAnalysisContext` is the only holder of the syntax tree and the semantic model.', 'RefactorIQ.Business/Services/LanguageRegistry.cs'],
    ['Inheritance', 'Entities derive from `BaseEntity`; fixable rules derive from `FixableRuleBase`; specific repositories derive from `GenericRepository<TEntity>`.', 'RefactorIQ.Languages.CSharp/Refactoring/FixableRuleBase.cs'],
    ['Polymorphism', `The analyzer iterates over ${rules.length} \`ICodeSmellDetector\` objects and calls \`Detect\` on each without knowing its class.`, 'RefactorIQ.Languages.CSharp/Analysis/CSharpCodeAnalyzer.cs'],
    ['Composition', '`CSharpLanguageProvider` is composed of an analyzer, a refactorer and a validator; services are composed of repositories and a unit of work.', 'RefactorIQ.Languages.CSharp/CSharpLanguageProvider.cs'],
  ], { widths: [15, 55, 30] });

  c.h2('11.2 SOLID Principles');
  c.p('{{tbl:solid}} shows each principle with its implementing component, the source file and the evidence. Two principles are discussed in more detail below because they carry the architecture: the Liskov Substitution Principle and the Dependency Inversion Principle.');
  c.landscape(() => {
    c.table('solid', 'SOLID principles in the implementation', ['Principle', 'Definition', 'Implementing Component', 'Actual Source File', 'Explanation', 'Verification Evidence'], [
      ['Single Responsibility (SRP)', 'A class has one reason to change.', 'One detector per smell (e.g. `LongMethodDetector`); controllers that only translate HTTP; `OwnedAnalysisReader`; `AuditLogService`', 'RefactorIQ.Languages.CSharp/Detectors/LongMethodDetector.cs; RefactorIQ.WebApi/Controllers/RefactoringController.cs', 'A change of the Long Method rule touches one class. A controller action is one expression that delegates to a Business interface.', 'LayerDependencyTests.Controllers_depend_only_on_business_interfaces'],
      ['Open/Closed (OCP)', 'Open for extension, closed for modification.', '`ICodeSmellDetector`, `IRefactoringRule`, `ILanguageProvider`, `LanguageRegistry`', 'RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs; RefactorIQ.Business/Services/LanguageRegistry.cs', 'A new rule or language is a new class plus one registration line. There is no `switch` or `if` chain on a rule or language identifier.', 'ExtensibilityTests.A_new_rule_is_picked_up_after_one_registration; ExtensibilityTests.A_new_language_works_end_to_end_after_one_registration; SourceRuleTests.No_layer_outside_the_language_module_mentions_a_language_id'],
      ['Liskov Substitution (LSP)', 'Objects of a subtype can replace objects of the base type without breaking the program.', `All ${rules.length} detectors behind \`ICodeSmellDetector\`; all ${fixable.length} rules behind \`IRefactoringRule\`; any \`ILanguageProvider\``, 'RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs; RefactorIQ.Common/Analysis/Contracts.cs', 'Every implementation honours the same contract: no exception for "unsupported", no side effect, deterministic order of results. The analyzer and the services therefore treat all implementations alike.', 'ExtensibilityTests (a fake provider and a fake rule replace the real ones); DeterminismTests'],
      ['Interface Segregation (ISP)', 'Clients do not depend on methods they do not use.', '`ICodeAnalyzer`, `ICodeRefactorer`, `ICodeValidator` instead of one large interface; `IGenericRepository<TEntity>` with seven members', 'RefactorIQ.Common/Analysis/Contracts.cs; RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs', '`CodeAnalysisService` uses only the analyzer; `RefactoringService` the refactorer and the validator. The repository has no bulk-delete or other rarely needed member.', 'LayerDependencyTests.Generic_repository_stays_small_and_has_no_bulk_delete'],
      ['Dependency Inversion (DIP)', 'High-level modules depend on abstractions, not on low-level modules.', 'Business services depend on `IAnalysisRepository`, `IUnitOfWork`, `ILanguageRegistry`, `ITokenService`, `ICurrentUser`', 'RefactorIQ.Business/Services/CodeAnalysisService.cs; RefactorIQ.Business/RefactorIQ.Business.csproj', 'The Business project has no reference to EF Core, Npgsql, Roslyn or ASP.NET Core. The interfaces it needs from the web layer (`ITokenService`, `ICurrentUser`) are declared in Business and implemented in WebApi.', 'LayerDependencyTests.Business_services_receive_abstractions_never_concrete_repositories_or_a_db_context; LayerDependencyTests.Layer_does_not_reference_what_it_must_not_know'],
    ], { widths: [11, 13, 20, 20, 20, 16], size: 8.5 });
  });
  c.h3('Liskov Substitution Principle in detail');
  c.p(`The analyzer holds its detectors as \`IEnumerable<ICodeSmellDetector>\` and the engine its rules as \`IEnumerable<IRefactoringRule>\`. Neither contains a type test. This works only because every implementation keeps the promises of the interface: \`Detect\` returns a list (possibly empty) and never throws for code it has no opinion about; it does not modify the context; its results depend only on the context. A rule that cannot fix an occurrence does not throw either — it returns a \`FixDecision\` with a reason. The interface is shown below; the architecture test replaces the real implementations by fakes and runs the unchanged services against them.`);
  c.code(c.snippet('RefactorIQ.Languages.CSharp/Detectors/ICodeSmellDetector.cs', /public interface ICodeSmellDetector/, 6));
  c.h3('Dependency Inversion Principle in detail');
  c.p('`CodeAnalysisService` is a high-level module: it implements the use case "analyse source code". Its constructor names only abstractions:');
  c.code(c.snippet('RefactorIQ.Business/Services/CodeAnalysisService.cs', /public class CodeAnalysisService\(/, 8));
  c.p('The direction of the source-code dependency is inverted with respect to the flow of control. At run time the service calls the repository, which calls EF Core, which calls PostgreSQL. At compile time `RefactorIQ.Business` knows none of them. The same holds for the compiler platform: the service asks `ILanguageRegistry` for a provider and never sees a Roslyn type.');

  c.h2('11.3 Dependency Injection');
  c.p('**Dependency Injection is not the Dependency Inversion Principle.** DIP is a design rule about which module may know which: it is satisfied by the interfaces and project references described above and would hold even if objects were created by hand. Dependency injection (DI) is a technique for supplying the objects: a class receives its collaborators through its constructor instead of creating them, and a container builds the object graph. RefactorIQ uses the built-in container of ASP.NET Core; each layer contributes one extension method, and `Program.cs` — the composition root — calls them.');
  c.table('di-lifetimes', 'Service lifetimes', ['Lifetime', 'Services', 'Reason'], [
    ['Singleton', 'Detectors, rules, `CSharpRefactoringEngine`, `CSharpCodeAnalyzer`, `CSharpCodeValidator`, `CSharpLanguageProvider`, `LanguageRegistry`, `AnalysisRunner`, `MetadataReferenceProvider`, `JwtTokenService`, `PasswordHasher<User>`', 'Stateless or holding only immutable, shareable state (reference assemblies, concurrency slots).'],
    ['Scoped (per request)', '`RefactorDbContext`, repositories, `UnitOfWork`, all use-case services, `OwnedAnalysisReader`, `AuditLogService`, `HttpCurrentUser`', 'They hold state of one request: the change tracker, the current user.'],
  ], { widths: [16, 54, 30] });
  c.p('A singleton never captures a scoped service. The container is built with `ValidateScopes` and `ValidateOnBuild`, and the tests `ExtensibilityTests.Stateless_parts_are_singletons_and_everything_per_request_is_scoped` and `ExtensibilityTests.The_real_container_can_build_every_controller` verify the registrations. A fixable rule is registered once and exposed through two interfaces:');
  c.code(c.snippet('RefactorIQ.Languages.CSharp/CSharpLanguageServiceCollectionExtensions.cs', /public static IServiceCollection AddRefactoringRule/, 8));

  c.h2('11.4 Generic Repository Pattern');
  c.p('Data access is hidden behind repositories. `IGenericRepository<TEntity>` offers the seven operations every aggregate needs; `GenericRepository<TEntity>` implements them once with `DbSet<TEntity>`. Specific repositories (`IUserRepository`, `IAnalysisRepository`, `ICodeSmellRepository`, `IRefactoringSuggestionRepository`, `IAuditLogRepository`) inherit them and add named queries such as the paged history. The open generic type is registered with one line, `AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>))`.');
  c.code(c.snippet('RefactorIQ.DataAccess/Interfaces/IGenericRepository.cs', /public interface IGenericRepository/, 11));
  c.p('The interface deliberately contains neither `SaveChanges` nor a bulk delete; `Add`, `Update` and `Remove` only register a change.');
  c.h2('11.5 Unit of Work Pattern');
  c.p('`IUnitOfWork` has a single method, `SaveChangesAsync`. A service performs all changes of a business operation through repositories and then commits them together; EF Core wraps the statements in one transaction. `UnitOfWork` is also the place where persistence exceptions are translated into domain errors (`ConcurrencyConflictException`), so that the Business layer needs no reference to EF Core. The test `SourceRuleTests.Repositories_leave_saving_to_the_unit_of_work` guarantees that no repository saves on its own.');
  c.h2('11.6 Strategy Pattern');
  c.p(`Each code smell is a strategy behind \`ICodeSmellDetector\`; each automatic fix is a strategy behind \`IRefactoringRule\`. The context classes \`CSharpCodeAnalyzer\` and \`CSharpRefactoringEngine\` receive all strategies from the container and apply them uniformly. \`FixableRuleBase\` adds a template method: its \`Detect\` fixes the algorithm (find matching nodes, test the smell, evaluate the fix decision, describe the finding) and the ${fixable.length} rules supply the steps \`IsMatch\`, \`Evaluate\`, \`CreateEdit\` and \`Describe\`.`);
  c.h2('11.7 Factory and Registry Patterns');
  c.table('patterns', 'Design patterns used', ['Pattern', 'Classes', 'Purpose'], [
    ['Strategy', '`ICodeSmellDetector`, `IRefactoringRule` and their implementations', 'Interchangeable detection and fix algorithms'],
    ['Template Method', '`FixableRuleBase.Detect`, `RefactoringRuleBase`', 'Common detection algorithm with rule-specific steps'],
    ['Factory', '`CSharpAnalysisContextFactory.Create`; static creators `CodeEdit.Substitute`, `SubstituteKeeping`, `Unfold`, `Remove`', 'Controlled creation of the analysis context and of edits'],
    ['Registry', '`LanguageRegistry` (`ILanguageRegistry`)', 'Lookup of a language provider by identifier'],
    ['Repository', '`IGenericRepository<TEntity>` and specific repositories', 'Collection-like access to persistent entities'],
    ['Unit of Work', '`IUnitOfWork`, `UnitOfWork`', 'One commit per business operation'],
    ['Data Transfer Object', 'Records in `RefactorIQ.Common/Dtos`, `AnalysisMapper`', 'Entities never leave the API'],
    ['Dependency Injection', 'Extension methods `AddRefactorIqData`, `AddDataAccess`, `AddBusiness`, `AddCSharpLanguage`; `Program.cs`', 'Composition of the object graph'],
    ['Options', '`AnalysisOptions` through `IOptions<AnalysisOptions>`', 'Typed configuration of thresholds and limits'],
  ], { widths: [20, 48, 32] });
  c.p('`LanguageRegistry` receives every registered `ILanguageProvider` and resolves one by identifier; an unknown identifier raises `UnsupportedLanguageException`, which the API answers with 400 `language.unsupported`:');
  c.code(c.snippet('RefactorIQ.Business/Services/LanguageRegistry.cs', /public sealed class LanguageRegistry/, 17));
  c.h2('11.8 Language-Agnostic Extensibility');
  c.p('The contracts in `RefactorIQ.Common/Analysis` contain no type of any compiler. A language is described by `ILanguageProvider`: a descriptor, its rules, its samples and the three services analyzer, refactorer and validator. Findings, locations, rule descriptors, refactoring outcomes and validation reports are plain models. Entities store the language as a text identifier, so the schema is independent of the set of languages.');
  c.p('Adding a language therefore consists of two steps: a new project `RefactorIQ.Languages.<X>` that implements `ILanguageProvider`, and one call `Add<X>Language()` in `Program.cs`. Business, DataAccess, Data and the database remain unchanged. This is not only a claim: the architecture test `ExtensibilityTests.A_new_language_works_end_to_end_after_one_registration` registers a fake language and drives the unchanged services through it (NFR-022). Only C# is implemented and offered; the system ships no placeholder for other languages (Section 2.9).');

  // ------------------------------------------------------------------------------------------- 12 Verification
  const byStatus = (items) => items.reduce((counts, item) => ({ ...counts, [item.status]: (counts[item.status] || 0) + 1 }), {});
  const statusNames = ['Verified', 'Partially Verified', 'Manually Verified', 'Not Verified', 'Not Applicable'];
  const frStatus = byStatus(requirements.functional);
  const nfrStatus = byStatus(requirements.nonFunctional);
  const withTest = all.filter((item) => item.tests.length).length;
  const testList = (item) => (item.tests.length ? item.tests.map((test) => test.replace(/^([A-Za-z]+Tests)\./, '$1.​').replace(/_/g, '_​')) : '—');
  const describeClass = {
    CodeAnalyzerTests: 'Parsing, status classification, diagnostics, limits', BehaviourComparisonTests: 'Trusted fixtures compiled and executed before and after a fix (test project only)',
    AnalysisMapperTests: 'Mapping of entities to DTOs', AnalysisRunnerTests: 'Concurrency slots, time limit, release of slots', SourceTextTests: 'File-name sanitising, hashing, line counting',
    DeepNestingDetectorTests: 'RF007', LongMethodDetectorTests: 'RF004', LongParameterListDetectorTests: 'RF005', MagicNumberDetectorTests: 'RF006',
    DeterminismTests: 'Repeated runs and machine culture', RefactoringEngineTests: 'Fixed point, rollback, overlapping fixes, nesting guard, line endings', RuleInteractionTests: 'Rules that enable or overlap each other',
    DoubleNegationTests: 'RF003 with its safety matrix', RedundantBooleanComparisonTests: 'RF001 with its safety matrix', RedundantCastTests: 'RF010', RedundantElseTests: 'RF009', RedundantIfElseTests: 'RF002 with its safety matrix',
    RedundantParenthesesTests: 'RF012', UnusedLocalVariableTests: 'RF008', UnusedUsingDirectiveTests: 'RF011', SampleCatalogTests: 'Built-in samples and their expected findings',
    AdminAndAuditTests: 'Audit log endpoint, recorded events, content restrictions', AnalysisApiTests: 'Create, list, read, delete, download, validation of submissions', AuthApiTests: 'Registration, sign-in, token, password storage',
    DatabaseRoleTests: 'Privileges of the database roles', DatabaseSchemaTests: 'Migration from scratch, constraints, relationships, UTC', OwnershipTests: 'Foreign analyses answered with 404 and audited',
    PlatformTests: 'Health endpoint, Swagger, error format, fallback policy', RefactoringApiTests: 'Preview, apply, undo, concurrency conflicts, stale preview', RepositoryTests: 'Generic repository, unit of work, transactions',
    ExtensibilityTests: 'New rule and new language by registration; container validation', LayerDependencyTests: 'Project and type dependencies of the layers', SourceRuleTests: 'Source-level rules: no execution, no text-based analysis, UTC, no blocking calls, no secrets',
  };
  const classTable = (suite) => Object.entries(evidence.perClass[suite]).sort(([a], [b]) => a.localeCompare(b)).map(([name, count]) => {
    if (!describeClass[name]) c.fail(`No description for test class ${name}.`);
    return [name, describeClass[name] || '', String(count)];
  });

  c.h1('12 Requirements Verification and Validation');
  c.h2('12.1 Acceptance Criteria');
  c.p('Every functional requirement carries its own acceptance criterion (Section 4) and every non-functional requirement its measurable criterion (Section 5). In addition, the delivery as a whole is accepted when the criteria of {{tbl:acceptance}} hold. Their state was taken from the evidence run described in Section 12.8.');
  c.table('acceptance', 'Acceptance criteria of the delivery', ['ID', 'Criterion', 'Evidence', 'Result'], [
    ['A1', 'The solution builds without warnings (warnings are treated as errors).', 'Step "Build"', 'Met'],
    ['A2', 'All unit, integration and architecture tests pass.', `${evidence.unit.passed} + ${evidence.integration.passed} + ${evidence.architecture.passed} passed, 0 failed, 0 skipped`, 'Met'],
    ['A3', 'All end-to-end scenarios pass in the browser.', `${evidence.e2e.passed} passed, 0 failed, 0 skipped`, 'Met'],
    ['A4', 'The front end passes lint (including equal translation keys) and builds.', 'Steps "Frontend lint", "Frontend build"', 'Met'],
    ['A5', 'No secret is contained in a tracked file.', 'Step "Secret scan"', 'Met'],
    ['A6', 'The main flow analyse → preview → apply → undo works end to end.', 'E2E 5-6, E2E 7, E2E 8, E2E 9; Section 10', 'Met'],
    ['A7', 'Every requirement is traced to a component and a verification.', '{{tbl:rtm-fr}}, {{tbl:rtm-nfr}}', 'Met'],
  ], { widths: [7, 45, 38, 10] });
  c.h2('12.2 Verification Methods');
  c.table('methods', 'Verification methods', ['Method', 'Meaning', 'Used for'], [
    ['Test (unit)', 'Automated xUnit test of one class or of the engine without database or HTTP.', 'Rules, detectors, engine, mapping'],
    ['Test (integration)', 'Automated xUnit test through the HTTP API against the PostgreSQL test database.', 'Endpoints, security, persistence, concurrency'],
    ['Test (architecture)', 'Automated xUnit test that inspects assemblies, project files or source files.', 'Layer rules, forbidden calls, extensibility'],
    ['Test (end-to-end)', 'Automated Playwright scenario in Google Chrome against the running application.', 'User-visible behaviour'],
    ['Analysis', 'Evaluation of an automated tool step of the evidence run (build, lint, secret scan).', 'Build quality, translations, secrets'],
    ['Inspection', 'Review of source code or configuration.', 'Properties that are structural and not executable'],
    ['Demonstration', 'Observation of the running system; documented by screenshots in Section 10.', 'Presentation requirements'],
  ], { widths: [20, 50, 30] });
  c.p('The status values of the traceability matrix are: **Verified** — covered by an automated test or tool step that passed in the evidence run; **Partially Verified** — the stated part is covered by automated tests, the rest was not measured; **Manually Verified** — verified by inspection or demonstration only; **Not Verified**; **Not Applicable**.');

  c.h2('12.3 Requirements Traceability Matrix');
  c.p(`{{tbl:rtm-fr}} and {{tbl:rtm-nfr}} trace all ${all.length} requirements to use cases, implementing components, source files, verification methods and tests. The generator of this document verifies the matrix programmatically: identifiers are consecutive and unique; every referenced use case, source file, test class, test method, end-to-end scenario and evidence step exists; every use case is realised by at least one functional requirement and the links agree in both directions; a requirement may be marked Verified only if it names an automated test or evidence step. The result of this check is stored in \`Sources/consistency-report.txt\`.`);
  c.table('rtm-coverage', 'Coverage of the traceability matrix', ['Status', 'Functional', 'Non-functional', 'Total'], [
    ...statusNames.map((status) => [status, String(frStatus[status] || 0), String(nfrStatus[status] || 0), String((frStatus[status] || 0) + (nfrStatus[status] || 0))]),
    ['Total', String(requirements.functional.length), String(requirements.nonFunctional.length), String(all.length)],
  ], { widths: [40, 20, 20, 20], boldFirst: true });
  c.p(`${withTest} of ${all.length} requirements (${Math.round((withTest / all.length) * 100)} %) name at least one automated test or evidence step. All ${useCases.length} use cases are traced to functional requirements, and all ${requirements.functional.length} functional requirements are traced to at least one use case or are marked as system-wide.`);
  c.landscape(() => {
    c.table('rtm-fr', 'Requirements traceability matrix: functional requirements', ['Requirement ID', 'Description', 'Related Use Case', 'Implementing Component', 'Source File', 'Verification Method', 'Related Test', 'Status'], requirements.functional.map((item) => [
      item.id, item.name, item.uc.length ? item.uc.join(', ') : '—', item.comp, item.src.map((file) => file.split('/').slice(-1)[0]), item.method, testList(item), item.status,
    ]), { widths: [7, 13, 8, 16, 15, 9, 24, 8], size: 7.5, splitRows: true });
    c.table('rtm-nfr', 'Requirements traceability matrix: non-functional requirements', ['Requirement ID', 'Description', 'Related Use Case', 'Implementing Component', 'Source File', 'Verification Method', 'Related Test', 'Status'], requirements.nonFunctional.map((item) => [
      item.id, item.name, '—', item.comp, item.src.map((file) => file.split('/').slice(-1)[0]), item.method, testList(item), item.status,
    ]), { widths: [7, 13, 8, 16, 15, 9, 24, 8], size: 7.5, splitRows: true });
  });

  c.h2('12.4 Unit Testing');
  c.p(`The ${evidence.unit.total} unit tests exercise the language module and the Business helpers without database and without HTTP. Every detector has positive, negative, boundary and false-positive cases; every fixable rule is tested against the safety cases of {{tbl:safety-cases}} that can occur for it; the engine is tested for determinism, idempotence, overlapping fixes and rollback.`);
  c.table('tests-unit', 'Unit test classes', ['Test class', 'Subject', 'Tests'], classTable('Unit'), { widths: [36, 52, 12] });
  c.h2('12.5 Integration Testing');
  c.p(`The ${evidence.integration.total} integration tests start the API in process (\`WebApplicationFactory\`) and use the real PostgreSQL database \`refactoriq_test\`, which is migrated from scratch. No in-memory substitute is used (NFR-026). The fixture refuses to run against a database whose name does not end in \`_test\`.`);
  c.table('tests-integration', 'Integration test classes', ['Test class', 'Subject', 'Tests'], classTable('Integration'), { widths: [36, 52, 12] });
  c.h2('12.6 Architecture Testing');
  c.p(`The ${evidence.architecture.total} architecture tests turn the rules of Section 7.2 and several coding rules into executable checks. They inspect compiled assemblies, project files and source files.`);
  c.table('tests-architecture', 'Architecture test classes', ['Test class', 'Subject', 'Tests'], classTable('Architecture'), { widths: [36, 52, 12] });
  c.h2('12.7 End-to-End Testing');
  c.p(`The ${evidence.e2e.total} end-to-end scenarios drive the Release build through Google Chrome with Playwright. Each scenario creates its own account, so the scenarios are independent.`);
  c.table('tests-e2e', 'End-to-end scenarios', ['ID', 'Scenario', 'Specification file'], e2eTitles.map((test) => [`E2E ${test.id}`, test.title.slice(test.title.indexOf('. ') + 2), test.file]), { widths: [12, 66, 22] });

  c.h2('12.8 Test Results');
  c.p(`The results below are those of the newest completely passed run of \`Scripts/Test.ps1\`, stored in \`Evidence/${evidence.run}\` (run of ${evidence.date}; ${evidence.environment}). The numbers were read from \`summary.txt\` and the TRX result files of that folder when this document was generated. The run was not repeated for this document, because no application source code was changed afterwards.`);
  c.table('test-results', 'Test results of the evidence run', ['Step', 'Result', 'Details'], evidence.steps.map((step) => [step.name, step.status, step.detail]), { widths: [28, 12, 60], boldFirst: true });
  c.table('test-totals', 'Automated tests by level', ['Level', 'Passed', 'Failed', 'Skipped', 'Total'], [
    ...[['Unit', evidence.unit], ['Integration', evidence.integration], ['Architecture', evidence.architecture], ['End-to-end', evidence.e2e]].map(([name, counts]) => [name, String(counts.passed), String(counts.failed), String(counts.skipped), String(counts.total)]),
    ['Total', String(evidence.unit.passed + evidence.integration.passed + evidence.architecture.passed + evidence.e2e.passed), '0', '0', String(evidence.total)],
  ], { widths: [40, 15, 15, 15, 15], boldFirst: true });

  c.h2('12.9 Known Limitations');
  c.table('verification-limits', 'Limitations of the verification', ['ID', 'Limitation'], [
    ['V1', `${(frStatus['Manually Verified'] || 0) + (nfrStatus['Manually Verified'] || 0)} requirements are verified by inspection or demonstration only and ${(frStatus['Partially Verified'] || 0) + (nfrStatus['Partially Verified'] || 0)} are partially verified; they are marked accordingly in the traceability matrix.`],
    ['V2', 'No load or stress test was performed. The limits of Section 5.12 are tested functionally (a limit is enforced), not for throughput.'],
    ['V3', 'No response-time measurements other than the enforced time limit exist; this document therefore states no response-time figures.'],
    ['V4', 'Minimum hardware was not measured (Section 2.5).'],
    ['V5', 'The interface was tested in Google Chrome only, on Windows 11 only.'],
    ['V6', 'The automated tests show the absence of the tested faults; they do not prove that a refactoring preserves behaviour in general (Section 9.4).'],
    ['V7', 'The database schema is documented from catalogue queries; pgAdmin screenshots are not included (Section 8.1).'],
    ['V8', 'The product limitations themselves are listed in Section 2.9.'],
  ], { widths: [8, 92] });

  // ------------------------------------------------------------------------------------------- 13 - 15
  c.h1('13 Future Enhancements');
  c.p('The following extensions are **not implemented**. They are listed to show where the architecture can grow; none of them is a requirement of this specification.');
  c.table('future', 'Possible future enhancements', ['ID', 'Enhancement', 'Affected parts', 'Remark'], [
    ['E1', 'Further languages (for example Java)', 'New project RefactorIQ.Languages.<X>, one registration', 'Prepared by the contracts of Section 11.8'],
    ['E2', 'Analysis of projects and solutions', 'Language module, submission, data model', 'Would allow cross-file rules and removal of unused members'],
    ['E3', 'Further rules; guided fixes for RF004–RF007 (extract method, introduce constant)', 'Language module', 'Requires user decisions such as names'],
    ['E4', 'Account administration and password reset', 'Business, WebApi, front end', 'See limitation L6'],
    ['E5', 'Refresh tokens and token revocation', 'Business, WebApi', 'See limitation L7'],
    ['E6', 'HTTPS and network deployment', 'Hosting configuration', 'See limitation L8'],
    ['E7', 'Distributed limiter for several server nodes', 'AnalysisRunner', 'See limitation L9'],
    ['E8', 'Export of analysis reports', 'Business, front end', '—'],
    ['E9', 'Cross-platform operating scripts', 'Scripts', 'See limitation L10'],
    ['E10', 'Continuous-integration pipeline', 'Repository', 'Scripts/Test.ps1 already produces the evidence locally'],
  ], { widths: [7, 36, 30, 27] });

  c.h1('14 Conclusion');
  c.p(
    `This document has specified RefactorIQ with ${requirements.functional.length} functional requirements, ${requirements.nonFunctional.length} non-functional requirements and ${useCases.length} use cases, and has shown their realisation in a layered architecture, a relational data model and a rule-based analysis engine built on the semantic model of the C# compiler.`,
    `The central design decision of the product is restraint: of ${rules.length} detected code smells only ${fixable.length} are fixed automatically, and each of those only where its preconditions are verified; every other occurrence is reported with a reason. Results are deterministic and idempotent, submitted code is never executed, and the system does not claim behavioural equivalence.`,
    `All requirements are traced to components and to verification. In the evidence run, ${evidence.total} automated tests passed without failure or skip, and the build, lint and secret-scan steps passed. The limitations of the product and of its verification are stated in Sections 2.9 and 12.9.`);

  c.h1('15 References');
  c.ol([
    'ISO/IEC/IEEE 29148:2018, *Systems and software engineering — Life cycle processes — Requirements engineering*. International Organization for Standardization, 2018.',
    'IEEE Std 830-1998, *IEEE Recommended Practice for Software Requirements Specifications*. Institute of Electrical and Electronics Engineers, 1998.',
    'Object Management Group, *OMG Unified Modeling Language (UML), Version 2.5.1*, 2017. [https://www.omg.org/spec/UML/2.5.1](https://www.omg.org/spec/UML/2.5.1)',
    'I. Sommerville, *Software Engineering*, 10th ed. Pearson, 2015.',
    'M. Fowler, *Refactoring: Improving the Design of Existing Code*, 2nd ed. Addison-Wesley, 2018.',
    'M. Fowler, *Patterns of Enterprise Application Architecture*. Addison-Wesley, 2002.',
    'E. Gamma, R. Helm, R. Johnson, J. Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software*. Addison-Wesley, 1994.',
    'R. C. Martin, *Clean Architecture: A Craftsman’s Guide to Software Structure and Design*. Prentice Hall, 2017.',
    'M. Jones, J. Bradley, N. Sakimura, *JSON Web Token (JWT)*, RFC 7519, IETF, 2015. [https://www.rfc-editor.org/rfc/rfc7519](https://www.rfc-editor.org/rfc/rfc7519)',
    'M. Nottingham, E. Wilde, *Problem Details for HTTP APIs*, RFC 7807, IETF, 2016. [https://www.rfc-editor.org/rfc/rfc7807](https://www.rfc-editor.org/rfc/rfc7807)',
    'Microsoft, *The .NET Compiler Platform SDK (Roslyn APIs)*. [https://learn.microsoft.com/dotnet/csharp/roslyn-sdk/](https://learn.microsoft.com/dotnet/csharp/roslyn-sdk/)',
    'Microsoft, *ASP.NET Core documentation*. [https://learn.microsoft.com/aspnet/core/](https://learn.microsoft.com/aspnet/core/)',
    'Microsoft, *Entity Framework Core documentation*. [https://learn.microsoft.com/ef/core/](https://learn.microsoft.com/ef/core/)',
    'The PostgreSQL Global Development Group, *PostgreSQL 18 Documentation*. [https://www.postgresql.org/docs/18/](https://www.postgresql.org/docs/18/)',
    'Meta Platforms, *React documentation*. [https://react.dev/](https://react.dev/)',
    'Microsoft, *Playwright documentation*. [https://playwright.dev/](https://playwright.dev/)',
    'RefactorIQ project documents in the repository: `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `PROJECT_STATUS.md`, `Documentation/13_TEST_REPORT.md`, and the evidence folder `Evidence/' + evidence.run + '`.',
  ]);

  // ------------------------------------------------------------------------------------------- Appendices
  c.h1('Appendix A Glossary');
  c.table('glossary', 'Glossary', ['Term', 'Definition'], [
    ['Analysis', 'One stored examination of one source file: the original code, its status, findings, suggestions and refactoring state.'],
    ['Audit log', 'The record of security-relevant and business events kept in the table AuditLogs.'],
    ['Auto-fixable', 'Property of a finding whose automatic fix has passed all safety preconditions.'],
    ['Batch', 'The set of fixes applied by one apply operation; the unit of undo.'],
    ['Code smell', 'A characteristic of source code that does not prevent it from working but indicates a weakness of readability or design.'],
    ['Compilation', 'The object of the compiler platform that binds syntax trees to symbols and types and reports diagnostics.'],
    ['Detector', 'A class that finds the occurrences of one code smell (`ICodeSmellDetector`).'],
    ['Deterministic', 'The same input always produces the same output.'],
    ['Diagnostic', 'A message of the compiler (error, warning or hidden information) with an identifier such as CS1002.'],
    ['Finding', 'One reported occurrence of a code smell with rule, position and message; stored in the table CodeSmells.'],
    ['Fix', 'The automatic transformation that removes one finding.'],
    ['Fixed point', 'The state in which a further refactoring pass changes nothing.'],
    ['Idempotent', 'Applying an operation to its own result has no further effect.'],
    ['Language provider', 'The object through which the system uses one programming language (`ILanguageProvider`).'],
    ['Precondition', 'A condition that must be verified on the semantic model before a fix may be applied.'],
    ['Refactoring', 'A change of the internal structure of code that is intended not to change its observable behaviour.'],
    ['Rollback', 'Discarding a fix whose validation failed.'],
    ['Rule', 'A detector together with its descriptor and, for fixable rules, its fix; identified as RF001 to RF012.'],
    ['Semantic model', 'The object of the compiler platform that answers questions about types and symbols of a syntax tree.'],
    ['Suggestion', 'The proposal attached to a finding: an automatic fix or manual advice.'],
    ['Syntax tree', 'The complete, immutable tree representation of a source text including trivia.'],
    ['Trivia', 'The parts of a source text that are not tokens: white space, line ends, comments, preprocessor directives.'],
    ['Validation', 'The checks that a refactored text must pass: syntax, structure, semantic comparison, compilation.'],
  ], { widths: [22, 78], boldFirst: true });

  c.landscape(() => {
    c.h1('Appendix B API Endpoint Catalog');
    c.p('{{tbl:api-catalog}} lists all endpoints of the Web API. All error responses are problem documents (`ProblemDetails`) with a stable `code`. "Owner" means that the analysis must belong to the caller; a foreign identifier is answered with 404.');
    c.table('api-catalog', 'REST API endpoint catalogue', ['Method', 'Endpoint', 'Description', 'Authentication', 'Required Role', 'Request DTO', 'Response DTO', 'Status Codes', 'Related Requirement'], [
      ['POST', '/api/auth/register', 'Create an account and sign in', 'None', '—', 'RegisterRequest', 'AuthResponse', '201, 400, 409', 'FR-001, FR-002, FR-003'],
      ['POST', '/api/auth/login', 'Sign in', 'None', '—', 'LoginRequest', 'AuthResponse', '200, 400, 401', 'FR-006, FR-011'],
      ['GET', '/api/auth/me', 'Profile of the current user', 'Bearer token', 'User or Admin', '—', 'UserDto', '200, 401', 'FR-004'],
      ['GET', '/api/languages', 'Supported languages', 'Bearer token', 'User or Admin', '—', 'LanguageDto[]', '200, 401', 'FR-018'],
      ['GET', '/api/languages/{languageId}/samples', 'Built-in samples of a language', 'Bearer token', 'User or Admin', '—', 'CodeSampleDto[]', '200, 400, 401', 'FR-016'],
      ['GET', '/api/rules', 'Rule catalogue (optional query: language)', 'Bearer token', 'User or Admin', '—', 'RuleDto[]', '200, 400, 401', 'FR-053'],
      ['POST', '/api/analyses', 'Analyse source code and store the result', 'Bearer token', 'User or Admin', 'CreateAnalysisRequest', 'AnalysisDetailDto', '201, 400, 401, 408, 413, 422, 429', 'FR-017, FR-019, FR-021'],
      ['GET', '/api/analyses', 'Paged history (query: page, pageSize, search)', 'Bearer token', 'User or Admin', 'AnalysisQuery (query string)', 'PagedResult<AnalysisSummaryDto>', '200, 401', 'FR-048'],
      ['GET', '/api/analyses/{id}', 'One analysis with findings', 'Bearer token', 'Owner', '—', 'AnalysisDetailDto', '200, 401, 404', 'FR-009, FR-049'],
      ['GET', '/api/analyses/{id}/smells', 'Findings of an analysis', 'Bearer token', 'Owner', '—', 'CodeSmellDto[]', '200, 401, 404', 'FR-026, FR-028'],
      ['DELETE', '/api/analyses/{id}', 'Delete an analysis (query: version)', 'Bearer token', 'Owner', '—', '—', '204, 401, 404, 409', 'FR-050, FR-064'],
      ['GET', '/api/analyses/{id}/download', 'Download code (query: version = original | refactored)', 'Bearer token', 'Owner', '—', 'text/plain attachment', '200, 400, 401, 404', 'FR-051, FR-052'],
      ['POST', '/api/analyses/{id}/refactor/preview', 'Compute a refactoring without storing it', 'Bearer token', 'Owner', 'RefactorRequest', 'RefactoringPreviewDto', '200, 400, 401, 404, 408, 409, 429', 'FR-033, FR-034'],
      ['POST', '/api/analyses/{id}/refactor/apply', 'Apply all or selected fixes', 'Bearer token', 'Owner', 'RefactorRequest', 'RefactoringResultDto', '200, 400, 401, 404, 408, 409, 429', 'FR-036, FR-037, FR-065'],
      ['POST', '/api/analyses/{id}/refactor/undo', 'Undo the last apply operation', 'Bearer token', 'Owner', 'UndoRequest', 'RefactoringResultDto', '200, 401, 404, 408, 409, 429', 'FR-046, FR-047'],
      ['GET', '/api/dashboard', 'Statistics of the current user', 'Bearer token', 'User or Admin', '—', 'DashboardDto', '200, 401', 'FR-012'],
      ['GET', '/api/admin/logs', 'Paged audit log (query: page, pageSize, action, userName)', 'Bearer token', 'Admin', 'AuditLogQuery (query string)', 'PagedResult<AuditLogDto>', '200, 401, 403', 'FR-055'],
      ['GET', '/health', 'Readiness including the database', 'None', '—', '—', 'Health status text', '200, 503', 'FR-069'],
      ['GET', '/swagger', 'OpenAPI document and Swagger UI', 'None', '—', '—', 'HTML / JSON', '200', 'FR-068'],
    ], { widths: [6, 19, 17, 8, 8, 11, 13, 9, 9], size: 7.5, mono: [1] });
  });

  c.h1('Appendix C Additional Technical Tables');
  c.table('error-codes', 'Error handling: exception classes, status and codes', ['Situation', 'HTTP status', 'Error code', 'Handling'], [
    ['Request model invalid', '400', 'validation.failed', 'Field errors in the problem document'],
    ['Unknown language', '400', 'language.unsupported', 'UnsupportedLanguageException from LanguageRegistry'],
    ['Empty source / invalid file name', '400', 'analysis.source_empty, analysis.invalid_file_name', 'Rejected before analysis'],
    ['Invalid selection of fixes', '400', 'refactoring.invalid_selection', 'Rejected before refactoring'],
    ['No or invalid token', '401', 'auth.unauthenticated', 'JWT bearer challenge as problem document'],
    ['Wrong credentials / disabled account', '401', 'auth.invalid_credentials, auth.account_disabled', 'Generic message; LoginFailed audited'],
    ['Insufficient role', '403', 'auth.forbidden', 'UnauthorizedAccess audited'],
    ['Unknown or foreign analysis', '404', 'analysis.not_found', 'Foreign access audited as UnauthorizedAccess'],
    ['No refactored code to download', '404', 'refactoring.no_refactored_code', '—'],
    ['Unknown API route', '404', 'server.not_found', '—'],
    ['Time limit exceeded', '408', 'analysis.timeout', 'Work cancelled; AnalysisFailed audited'],
    ['Name taken', '409', 'auth.username_taken, auth.email_taken', '—'],
    ['Refactoring not possible in this state', '409', 'refactoring.unavailable, refactoring.nothing_to_undo', '—'],
    ['Outdated data', '409', 'concurrency.conflict, refactoring.stale_preview', 'Nothing written; client reloads'],
    ['Source too large', '413', 'analysis.source_too_large', '—'],
    ['Source too deeply nested', '422', 'analysis.too_complex', 'SourceNestingGuard'],
    ['All analysis slots busy', '429', 'analysis.busy', 'AnalysisRunner'],
    ['Unexpected exception', '500', 'server.unexpected', 'Logged with trace id; ApplicationError audited; no details to the client'],
  ], { widths: [28, 10, 32, 30], mono: [2] });
  c.table('audit-actions', 'Recorded audit actions', ['Action', 'Recorded when'], [
    ['UserRegistered', 'An account was created'], ['LoginSucceeded', 'A user signed in'], ['LoginFailed', 'A sign-in was refused'],
    ['AnalysisStarted', 'An analysis request was accepted'], ['AnalysisCompleted', 'An analysis was stored'], ['AnalysisFailed', 'An analysis ended with a controlled error'],
    ['RefactoringRequested', 'A preview or apply operation was requested'], ['RefactoringApplied', 'Fixes were applied and stored'], ['RefactoringRejected', 'An apply operation was refused'],
    ['RefactoringUndone', 'An apply operation was undone'], ['ValidationFailed', 'The independent final validation failed'], ['AnalysisDeleted', 'An analysis was deleted'],
    ['UnauthorizedAccess', 'A foreign analysis or an administrator page was requested'], ['ApplicationError', 'An unexpected exception occurred'],
  ], { widths: [30, 70], mono: [0] });
  c.table('business-rules', 'Business rules', ['ID', 'Rule', 'Requirements'], [
    ['BR-1', 'User names and e-mail addresses are unique independent of letter case; comparison uses invariant casing.', 'FR-002, NFR-032'],
    ['BR-2', 'An account created by registration always has the role User.', 'FR-001'],
    ['BR-3', 'An analysis belongs to exactly one user; only the owner can read, change or delete it. Administrators are no exception.', 'FR-009'],
    ['BR-4', 'The original code of an analysis is never modified.', 'NFR-028'],
    ['BR-5', 'Fixes are offered only for source without syntax and compilation errors.', 'FR-020, FR-041'],
    ['BR-6', 'A fix is applied only when all its preconditions are verified; otherwise the finding is reported with a reason.', 'FR-031, FR-042'],
    ['BR-7', 'Refactoring results are always recomputed on the server from the original code.', 'FR-038'],
    ['BR-8', 'Undo takes back the most recent apply operation only.', 'FR-046, FR-047'],
    ['BR-9', 'A write based on an outdated version of an analysis is refused.', 'FR-064, FR-065'],
    ['BR-10', 'The audit log never contains source code, passwords, hashes or tokens.', 'FR-058'],
    ['BR-11', 'All times are stored in UTC.', 'NFR-029'],
  ], { widths: [9, 66, 25] });
  c.table('reason-codes', 'Reason codes for withheld or rejected fixes', ['Reason code', 'Meaning'], [
    ['ManualRefactoringRequired', 'The rule has no automatic fix'],
    ['NullableOperand / DynamicOperand / OperandTypeUnresolved', 'The operand is not exactly of type bool'],
    ['UserDefinedOperator / ImplicitConversion', 'An operator or conversion with user-defined or implicit behaviour is involved'],
    ['ReturnTypeNotBoolean', 'The enclosing member does not return bool'],
    ['InsideExpressionTree / CallerArgumentExpression', 'The shape or text of the expression is observable'],
    ['ContainsCommentOrDirective', 'A comment or preprocessor directive would be lost'],
    ['InitializerHasSideEffects / ResourceLifetime', 'Removed or moved code has an effect'],
    ['NeedsEnclosingBlock / NameConflictInScope', 'The statements cannot be moved safely'],
    ['CastChangesMeaning', 'The cast is not an identity conversion'],
    ['AffectsOtherFiles', 'The directive is visible outside the analysed file'],
    ['SourceHasSyntaxErrors / SourceHasCompilationErrors', 'The source is not eligible for fixes'],
    ['TargetNotFound / NoLongerApplicable', 'An earlier fix changed or removed the occurrence'],
    ['StructuralValidationFailed / SemanticMismatch / CompilationValidationFailed', 'The step failed validation and was rolled back'],
  ], { widths: [45, 55], mono: [0] });

  c.h1('Appendix D Supporting Diagrams');
  c.p('All diagrams of this document are contained in Sections 6 to 8. {{tbl:diagram-files}} lists their editable sources and rendered files in `Documentation/SRS/Diagrams`; each `.mmd` source is rendered to `.svg` and `.png` with `node Scripts/DocTools/render-diagrams.mjs 2 Documentation/SRS/Diagrams`, and the use case diagram is generated by `Scripts/DocTools/srs/usecase-diagram.js`.');
  c.table('diagram-files', 'Diagram sources', ['Figure', 'Diagram', 'Source file'], [
    ['context', 'System context / context-level DFD', 'd01-system-context.mmd'], ['use-case', 'Use case diagram', 'usecase-diagram.js → d02-use-case.svg'],
    ['layers', 'Layered architecture', 'd03-layered-architecture.mmd'], ['components', 'Component diagram', 'd04-component.mmd'], ['packages', 'Package diagram', 'd05-package.mmd'],
    ['class-services', 'Class diagram, back-end services', 'd06-class-backend-services.mmd'], ['class-engine', 'Class diagram, analysis engine', 'd07-class-analysis-engine.mmd'], ['class-domain', 'Class diagram, domain and persistence', 'd08-class-domain-persistence.mmd'],
    ['deployment', 'Deployment diagram', 'd09-deployment.mmd'], ['erd', 'Entity relationship diagram', 'd10-er-diagram.mmd'],
    ['seq-auth', 'Sequence, registration and authentication', 'd11-seq-registration-authentication.mmd'], ['seq-analysis', 'Sequence, code analysis', 'd12-seq-code-analysis.mmd'], ['seq-preview', 'Sequence, refactoring preview', 'd13-seq-refactoring-preview.mmd'],
    ['seq-apply', 'Sequence, automatic refactoring', 'd14-seq-automatic-refactoring.mmd'], ['seq-undo', 'Sequence, undo', 'd15-seq-undo.mmd'], ['seq-history', 'Sequence, analysis history', 'd16-seq-analysis-history.mmd'],
    ['act-analysis', 'Activity, code analysis', 'd17-activity-code-analysis.mmd'], ['act-refactoring', 'Activity, refactoring', 'd18-activity-refactoring.mmd'], ['state', 'State machine, analysis life cycle', 'd19-state-analysis-lifecycle.mmd'],
    ['dfd0', 'DFD level 0', 'd20-dfd-level0.mmd'], ['dfd1-analysis', 'DFD level 1, code analysis', 'd21-dfd-level1-analysis.mmd'], ['dfd1-refactoring', 'DFD level 1, automatic refactoring', 'd22-dfd-level1-refactoring.mmd'],
  ].map(([figure, name, source]) => [`{{fig:${figure}}}`, name, source]), { widths: [14, 46, 40], mono: [2] });
  c.p('**Group log.** The repository contains no factual record of group meetings or of a division of work among several members; a group log is therefore not included.');
};
