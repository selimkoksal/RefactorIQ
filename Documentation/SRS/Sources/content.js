// Text of the RefactorIQ Software Requirements Specification, parts: front matter and Sections 1 - 3.
// The other parts are content-requirements.js, content-design.js and content-verification.js.
// Scripts/DocTools/srs/build-srs.js calls this module and renders the blocks as DOCX and Markdown.
'use strict';

const VERSION = '1.0';
const DATE = '14 December 2026';

module.exports = function buildContent(c) {
  const { requirements, useCases, rules, evidence, schema } = c;
  const fixable = rules.filter((rule) => rule.autoFix);
  const packages = Object.fromEntries([...c.read('Directory.Packages.props').matchAll(/Include="([^"]+)" Version="([^"]+)"/g)].map((match) => [match[1], match[2]]));
  const npm = { ...JSON.parse(c.read('RefactorIQ.Presentation/package.json')).dependencies, ...JSON.parse(c.read('RefactorIQ.Presentation/package.json')).devDependencies };
  const sdk = JSON.parse(c.read('global.json')).sdk.version;
  const facts = { fixable, packages, npm, sdk, VERSION, DATE };

  // ------------------------------------------------------------------------------------------- front matter
  c.front('Document Information');
  c.table('doc-info', 'Document information', ['Item', 'Value'], [
    ['Document title', 'Software Requirements Specification'],
    ['Product', 'RefactorIQ — Automated Source Code Analysis and Refactoring System'],
    ['Document version', VERSION],
    ['Date of issue', DATE],
    ['Status', 'Released for academic evaluation'],
    ['Author', 'Selim Bahadır Köksal'],
    ['Student ID', '[TO BE PROVIDED]'],
    ['Instructor', '[TO BE PROVIDED]'],
    ['Institution', 'Başkent University, Department of Computer Engineering'],
    ['Course', 'Software Engineering'],
    ['Academic year', '2026–2027'],
    ['Described software baseline', 'Branch main of the local Git repository, 12 analysis rules, 8 of them with an automatic fix'],
    ['Verification evidence', `Evidence/${evidence.run} — test run of ${evidence.date}, ${evidence.total} automated tests, all passed`],
    ['Structure and wording', 'Organised after the guidance of ISO/IEC/IEEE 29148:2018 and IEEE Std 830-1998. The document follows their recommended content; no formal certificate of conformance is claimed.'],
    ['Language', 'English'],
  ], { widths: [28, 72], boldFirst: true });
  c.p('Two fields of the cover page, **Student ID** and **Instructor**, could not be taken from the project sources and are marked `[TO BE PROVIDED]`. They are to be completed by the author before submission.');

  c.front('Revision History');
  c.table('revisions', 'Revision history', ['Version', 'Date', 'Author', 'Description of change'], [
    [VERSION, DATE, 'Selim Bahadır Köksal', 'First complete release. Describes the delivered system with rules RF001–RF012 and the automatic fixes for RF001–RF003 and RF008–RF012.'],
  ], { widths: [10, 17, 23, 50] });

  c.front('Table of Contents');
  c.toc('contents');
  c.front('List of Figures');
  c.toc('figures');
  c.front('List of Tables');
  c.toc('tables');

  // ------------------------------------------------------------------------------------------- 1 Introduction
  c.h1('1 Introduction');
  c.h2('1.1 Purpose');
  c.p(
    'This Software Requirements Specification (SRS) defines the requirements of **RefactorIQ**, a web application that analyses C# source code statically, reports code smells and applies automatic refactorings whose safety preconditions it can verify. The document states what the system shall do, under which constraints it operates, how its requirements are realised in the architecture and how each requirement has been verified.',
    'The specification describes the system as it is delivered. Every number, name and behaviour in this document was taken from the source code, the database catalogue, the configuration or the recorded test evidence of the project; nothing is specified that the delivered system does not contain. Planned extensions are confined to Section 13.');
  c.h2('1.2 Scope');
  c.p('RefactorIQ receives one C# source file at a time, parses and compiles it in memory with the Microsoft .NET Compiler Platform (Roslyn), evaluates twelve rules and stores the result. For eight of the rules the system can rewrite the code; each rewrite is preceded by a precondition check on the semantic model and followed by structural, semantic and compiler validation. The user previews, applies and undoes these changes and keeps a history of all analyses. {{tbl:scope}} delimits the product.');
  c.table('scope', 'Product scope', ['In scope', 'Out of scope'], [
    ['Static analysis of a single C# source file (text, uploaded .cs file or built-in sample)', 'Analysis of projects, solutions or several files at once; resolution of NuGet packages'],
    [`Detection of ${rules.length} code smells (RF001–RF012)`, 'Programming languages other than C# (the architecture allows them; none is implemented)'],
    [`Automatic, validated refactoring for ${fixable.length} rules; manual advice for the other ${rules.length - fixable.length}`, 'Automatic refactoring of Long Method, Long Parameter List, Magic Number and Deep Nesting'],
    ['Preview, apply, undo, download; history per user', 'Execution of submitted code; test generation; behavioural testing of submitted code'],
    ['Registration, authentication, roles User and Admin, audit log', 'Account administration screens (edit, disable, delete, password reset); external identity providers'],
    ['English and Turkish user interface', 'Any artificial-intelligence, cloud or paid service'],
    ['Local installation on one workstation', 'Internet-facing deployment, HTTPS termination, clustering'],
  ], { widths: [50, 50] });
  c.h2('1.3 Problem Definition');
  c.p(
    'Source code accumulates small defects of form that do not break a program but make it harder to read and change: a boolean compared with `true`, an `if`/`else` that only returns `true` and `false`, an unused variable, a cast that converts nothing. Developers recognise these code smells, yet finding them by eye is slow and removing them by hand is error-prone, because a change that looks harmless can alter the meaning of a program — for example when the operand is a nullable value, when an operator is user-defined or when a removed initializer has a side effect.',
    'Text-based tools cannot tell these cases apart, because the difference is not visible in the text. A tool that changes code must therefore reason on the syntax tree and on the types and symbols the compiler has bound, and it must refuse to change what it cannot verify. RefactorIQ addresses this problem for a deliberately small and well-defined set of rules: it reports every occurrence, fixes only the occurrences whose preconditions hold, explains every refusal and validates every result with the compiler.');
  c.h2('1.4 Project Objectives');
  c.table('objectives', 'Project objectives', ['ID', 'Objective', 'Realised by'], [
    ['O1', 'Detect a defined catalogue of code smells in C# code reliably, with positive, negative, boundary and false-positive cases covered by tests.', 'Section 4.6, Section 9.5'],
    ['O2', 'Apply only refactorings that are precondition-checked, semantically compared and compiler-validated, and roll back any step that fails.', 'Section 4.9, Section 4.10, Section 9.7'],
    ['O3', 'Produce deterministic and idempotent results.', 'Section 5.14'],
    ['O4', 'Never execute submitted code and survive hostile input.', 'Section 5.2, Section 5.12'],
    ['O5', 'Demonstrate a layered architecture with enforced dependency rules, SOLID design, repositories, a unit of work and dependency injection.', 'Section 7, Section 11'],
    ['O6', 'Allow a new rule or a new language to be added without changing existing classes.', 'Section 5.8, Section 11.8'],
    ['O7', 'Persist users, analyses, findings, suggestions and an audit trail in PostgreSQL through EF Core migrations.', 'Section 8'],
    ['O8', 'Prove the requirements with automated unit, integration, architecture and end-to-end tests.', 'Section 12'],
  ], { widths: [7, 68, 25] });
  c.h2('1.5 Intended Audience');
  c.table('stakeholders', 'Stakeholders and intended readers', ['Stakeholder', 'Interest in the system', 'Most relevant sections'], [
    ['Course instructor (evaluator)', 'Assesses requirements quality, architecture, SOLID, data design and verification against the source code.', 'Sections 4–9, 11, 12'],
    ['Student author (developer and maintainer)', 'Uses the document as the agreed definition of the system and as a guide for explaining the code.', 'All'],
    ['End user (developer or student analysing code)', 'Wants to know what the system detects, what it changes and what it refuses to change.', 'Sections 2, 4, 9, 10'],
    ['Administrator', 'Needs to know which events are recorded and how access is controlled.', 'Sections 4.15, 4.16, 5.2, 8.9'],
    ['Future contributor', 'Adds rules or languages.', 'Sections 7, 9, 11.8, 13'],
  ], { widths: [26, 52, 22] });
  c.h2('1.6 Definitions, Acronyms and Abbreviations');
  c.table('abbreviations', 'Acronyms and abbreviations', ['Term', 'Meaning'], [
    ['API', 'Application Programming Interface'],
    ['CRUD', 'Create, Read, Update, Delete'],
    ['DFD', 'Data Flow Diagram'],
    ['DI / DIP', 'Dependency Injection / Dependency Inversion Principle'],
    ['DML / DDL', 'Data Manipulation Language / Data Definition Language'],
    ['DTO', 'Data Transfer Object: the shape in which data leaves or enters the API'],
    ['E2E', 'End-to-end (test driven through the browser)'],
    ['EF Core', 'Entity Framework Core, the object-relational mapper used'],
    ['ERD', 'Entity Relationship Diagram'],
    ['FR / NFR', 'Functional Requirement / Non-Functional Requirement'],
    ['HTTP', 'Hypertext Transfer Protocol'],
    ['i18n', 'Internationalisation'],
    ['JSON', 'JavaScript Object Notation'],
    ['JWT', 'JSON Web Token (RFC 7519)'],
    ['OCP / SRP / LSP / ISP', 'Open/Closed, Single Responsibility, Liskov Substitution, Interface Segregation Principle'],
    ['REST', 'Representational State Transfer'],
    ['RFnnn', 'Identifier of an analysis rule of RefactorIQ, RF001 to RF012'],
    ['Roslyn', 'The .NET Compiler Platform (package Microsoft.CodeAnalysis.CSharp)'],
    ['RTM', 'Requirements Traceability Matrix'],
    ['SPA', 'Single-Page Application'],
    ['SRS', 'Software Requirements Specification'],
    ['UC', 'Use Case'],
    ['UML', 'Unified Modeling Language'],
    ['UoW', 'Unit of Work'],
    ['UTC', 'Coordinated Universal Time'],
  ], { widths: [24, 76], boldFirst: true });
  c.p('Domain terms such as *code smell*, *finding*, *fix*, *batch* and *fixed point* are defined in the glossary of Appendix A.');
  c.h2('1.7 References');
  c.p('The standards, books and technical documentation on which this document relies are listed in Section 15. Project documents are cited there as well; the engineering reference of the project is `docs/ARCHITECTURE.md` in the repository.');
  c.h2('1.8 Document Overview');
  c.p('Section 2 describes the product as a whole. Section 3 specifies its external interfaces. Sections 4 and 5 contain the functional and non-functional requirements; each requirement has a unique identifier. Section 6 presents the use case model. Sections 7 to 9 show how the requirements are realised: architecture and design models, database design, and the analysis and refactoring model. Section 10 documents the user interface with screenshots of the running system. Section 11 relates the code to software-engineering principles. Section 12 covers verification and contains the traceability matrix and the test results. Sections 13 to 15 close the document; the appendices hold the glossary, the API endpoint catalogue and reference tables.');
  c.p('**Conventions.** A requirement is stated with the verb *shall*. Functional requirements are numbered FR-001 to FR-' + String(requirements.functional.length).padStart(3, '0') + ', non-functional requirements NFR-001 to NFR-' + String(requirements.nonFunctional.length).padStart(3, '0') + ' and use cases UC-01 to UC-' + String(useCases.length).padStart(2, '0') + '. Priorities are **High** (the main flow analyse → preview → apply → undo and its safety cannot work without it), **Medium** (expected by users; the main flow works without it) and **Low** (convenience). Identifiers, figure numbers, table numbers and section numbers in the text are links in the electronic editions.');

  // ------------------------------------------------------------------------------------------- 2 Overall Description
  c.h1('2 Overall Description');
  c.h2('2.1 Product Perspective');
  c.p(
    'RefactorIQ is a self-contained product. It consists of a React single-page application, an ASP.NET Core Web API that also serves the built single-page application, and a PostgreSQL database. All three run on one workstation and communicate over the loopback interface; the system calls no external service. The system context is shown in {{fig:context}} (Section 7.1) and the deployment in {{fig:deployment}} (Section 7.9).',
    'The analysis capability is provided by a language module that is the only part of the system referencing the compiler platform. The rest of the system knows a language only through four small interfaces, so that the product is a language-independent analysis platform with one implemented language, C#.');
  c.h2('2.2 Product Functions');
  c.table('functions', 'Summary of product functions', ['Function group', 'Summary', 'Requirements'], requirements.functionalSections.map(([id, name]) => {
    const group = requirements.functional.filter((requirement) => requirement.sec === id);
    const summaries = {
      '4.1': 'Self-registration, unique identities, hashed passwords, profile, demonstration accounts.',
      '4.2': 'Sign-in with a signed token, token validation, roles, ownership of analyses, sign-out.',
      '4.3': 'Personal statistics and recent analyses.',
      '4.4': 'Editor, file upload, samples, validation of the submission.',
      '4.5': 'Parsing and compiling without execution, status classification, persistence, ordering.',
      '4.6': 'Twelve rules in three categories; finding content; thresholds; filters; editor markers.',
      '4.7': 'A suggestion per finding; reason when a fix is withheld; manual advice.',
      '4.8': 'Preview of all or selected fixes with difference view.',
      '4.9': 'Apply all or one fix; recomputation from the original code; layout preserved.',
      '4.10': 'Precondition check, step validation and rollback, final and independent validation.',
      '4.11': 'Undo of the last apply operation.',
      '4.12': 'Paged, searchable history; reopen; delete.',
      '4.13': 'Download of original and refactored code.',
      '4.14': 'Rule catalogue generated from the registered rules.',
      '4.15': 'Audit log review for administrators.',
      '4.16': 'Recording of fourteen kinds of events without sensitive content.',
      '4.17': 'English and Turkish interface; translation by stable identifiers.',
      '4.18': 'Uniform problem documents; generic answer to unexpected failures; interface states.',
      '4.19': 'Optimistic concurrency, stale-preview detection, analysis slots, complexity guard.',
      '4.20': 'OpenAPI description and health endpoint.',
    };
    return [`${id} ${name}`, summaries[id], `${group[0].id} – ${group[group.length - 1].id}`];
  }), { widths: [30, 50, 20] });
  c.h2('2.3 User Classes and Characteristics');
  c.table('user-classes', 'User classes', ['User class', 'Characteristics', 'Privileges', 'Frequency of use'], [
    ['Guest', 'Any visitor who is not signed in. No technical knowledge assumed beyond using a web form.', 'Register, sign in, switch language, read the API description.', 'Once per session'],
    ['Registered User', 'A developer or student who reads C#. Understands code smells at the level explained by the rule catalogue.', 'Everything in Sections 4.3–4.14 for their own analyses.', 'Regular'],
    ['Administrator', 'A registered user with the role Admin. Responsible for reviewing the audit trail.', 'As a registered user, plus the audit log. An administrator cannot open analyses of other users.', 'Occasional'],
  ], { widths: [17, 37, 30, 16] });
  c.h2('2.4 Operating Environment');
  c.table('environment', 'Operating environment', ['Element', 'Environment'], [
    ['Server operating system', 'Microsoft Windows 10 or 11, 64-bit (verified on Windows 11). Operating scripts require Windows PowerShell 5.1.'],
    ['Application runtime', `.NET 10 (SDK ${sdk} pinned in global.json); ASP.NET Core Kestrel web server on http://localhost:5080`],
    ['Database', `${schema.version}, dedicated cluster on localhost:${schema.port}, database ${schema.database}`],
    ['Client', 'A current desktop browser with JavaScript enabled; verified with Google Chrome (end-to-end tests) at a viewport of 1440 × 900 pixels'],
    ['Network', 'Loopback only; no Internet connection required at run time'],
    ['Machine culture', 'Any; verified under tr-TR, where culture-sensitive string operations would otherwise change results'],
  ], { widths: [26, 74], boldFirst: true });
  c.h2('2.5 Hardware Requirements');
  c.p('The system has no hardware requirement of its own beyond those of its prerequisites. No minimum configuration has been measured for this project; {{tbl:hardware}} therefore states the requirements qualitatively and refers to the vendors of the prerequisites for numeric minimums.');
  c.table('hardware', 'Hardware requirements', ['Resource', 'Requirement'], [
    ['Processor', 'A 64-bit (x64) processor supported by Windows 10/11 and .NET 10. Up to four analyses run in parallel, so a multi-core processor is recommended.'],
    ['Memory', 'Sufficient for the .NET runtime, a PostgreSQL instance and a browser at the same time. Each running analysis holds one syntax tree and one compilation of a source of at most 200 000 characters, and runs on a dedicated thread with an enlarged stack.'],
    ['Storage', 'Space for the .NET SDK, Node.js, PostgreSQL, the repository with its dependencies and the database cluster. Stored analyses contain the original and the refactored text of each file.'],
    ['Display', 'A desktop display; the interface was designed and verified at 1440 × 900 pixels.'],
    ['Network adapter', 'None required; all communication uses the loopback interface.'],
    ['Special hardware', 'None.'],
  ], { widths: [22, 78], boldFirst: true });
  c.h2('2.6 Software Requirements');
  c.p('{{tbl:stack}} lists the technology stack with the versions pinned in `Directory.Packages.props`, `global.json` and `package.json`. The values in the table were read from these files when this document was generated.');
  c.table('stack', 'Technology stack and pinned versions', ['Layer', 'Technology', 'Version', 'Purpose'], [
    ['Platform', '.NET SDK', sdk, 'Build and run time of all back-end projects'],
    ['Web API', 'ASP.NET Core Web API (Kestrel)', '10.0', 'HTTP endpoints, authentication, dependency injection'],
    ['Web API', 'Microsoft.AspNetCore.Authentication.JwtBearer', packages['Microsoft.AspNetCore.Authentication.JwtBearer'], 'Validation of bearer tokens'],
    ['Web API', 'Swashbuckle.AspNetCore', packages['Swashbuckle.AspNetCore'], 'OpenAPI document and Swagger UI'],
    ['Business', 'Microsoft.Extensions.Identity.Core', packages['Microsoft.Extensions.Identity.Core'], 'PasswordHasher<User>'],
    ['Analysis', 'Microsoft.CodeAnalysis.CSharp (Roslyn)', packages['Microsoft.CodeAnalysis.CSharp'], 'Parsing, compilation, semantic model'],
    ['Persistence', 'Microsoft.EntityFrameworkCore', packages['Microsoft.EntityFrameworkCore'], 'Object-relational mapping, migrations'],
    ['Persistence', 'Npgsql.EntityFrameworkCore.PostgreSQL', packages['Npgsql.EntityFrameworkCore.PostgreSQL'], 'PostgreSQL provider'],
    ['Database', 'PostgreSQL', schema.version.replace('PostgreSQL ', ''), 'Relational data store'],
    ['Front end', 'React / React DOM', npm.react.replace(/[\^~]/, ''), 'User interface'],
    ['Front end', 'TypeScript', npm.typescript.replace(/[\^~]/, ''), 'Typed front-end code'],
    ['Front end', 'Vite', npm.vite.replace(/[\^~]/, ''), 'Build tool'],
    ['Front end', 'Monaco Editor', npm['monaco-editor'].replace(/[\^~]/, ''), 'Code and difference editor, bundled locally'],
    ['Front end', 'i18next / react-i18next', `${npm.i18next.replace(/[\^~]/, '')} / ${npm['react-i18next'].replace(/[\^~]/, '')}`, 'Translations'],
    ['Testing', 'xunit', packages.xunit, 'Unit, integration and architecture tests'],
    ['Testing', 'Microsoft.AspNetCore.Mvc.Testing', packages['Microsoft.AspNetCore.Mvc.Testing'], 'In-process API host for integration tests'],
    ['Testing', 'Playwright', npm['@playwright/test'].replace(/[\^~]/, ''), 'End-to-end tests in Chrome'],
    ['Tooling', 'Node.js', evidence.environment.split('Node ')[1], 'Front-end build and tests (version of the evidence run)'],
  ], { widths: [14, 38, 14, 34] });
  c.h2('2.7 Design and Implementation Constraints');
  c.table('constraints', 'Design and implementation constraints', ['ID', 'Constraint', 'Origin'], [
    ['C1', 'The system shall run entirely on a local workstation and use no cloud, paid or artificial-intelligence service.', 'Project definition'],
    ['C2', 'The data store shall be PostgreSQL; SQLite, SQL Server and the EF Core in-memory provider are not permitted, also not in tests.', 'Course requirement'],
    ['C3', 'Schema changes shall be made only through EF Core Code First migrations.', 'Course requirement'],
    ['C4', 'The dependency rules of the layers (Section 7.2) shall hold and are enforced by architecture tests.', 'Architecture decision'],
    ['C5', 'Only the project RefactorIQ.Languages.CSharp may reference the compiler platform; its types shall not appear in contracts, DTOs or entities.', 'Architecture decision'],
    ['C6', 'Code shall be analysed and transformed on syntax trees, never with regular expressions or text replacement; no formatter is applied.', 'Safety'],
    ['C7', 'Submitted code shall never be executed; no assembly is emitted in production code.', 'Security'],
    ['C8', 'Secrets shall be stored only in .NET User Secrets or environment variables.', 'Security'],
    ['C9', 'Forbidden as unnecessary for this scope: microservices, CQRS, mediator libraries, event sourcing, message brokers, caches, containers, reflection-based plug-in loading.', 'Simplicity (KISS, YAGNI)'],
    ['C10', 'Code, identifiers and database names are English; the user interface is English and Turkish.', 'Project convention'],
    ['C11', 'Every class shall be simple enough to be explained by a student: small methods, one public class per file, comments that explain why.', 'Academic context'],
  ], { widths: [7, 73, 20] });
  c.h2('2.8 Assumptions and Dependencies');
  c.ul([
    'The prerequisites (.NET 10 SDK, Node.js, PostgreSQL 18 binaries, a Chromium-based browser) are installed; `Scripts/Setup.ps1` checks them and creates the database cluster, roles, databases and secrets.',
    'The reference assemblies of the locally installed .NET runtime are available; the analysis compiles submitted code against them. Code that needs other libraries is reported with compilation errors and is analysed but not fixed (FR-020).',
    'One submitted file is a complete compilation unit. Types declared in other files are unknown to the analysis.',
    'The workstation is trusted and used by a small number of users; the limits of Section 5.12 protect against accidental or deliberate overload, not against a hostile administrator of the machine.',
    'The clock of the workstation is correct; token lifetimes and timestamps depend on it.',
    'Users submit code they are entitled to submit. The original text is stored in the database until its owner deletes the analysis.',
  ]);
  c.h2('2.9 Current System Limitations');
  c.table('limitations', 'Current limitations of the delivered system', ['ID', 'Limitation', 'Consequence'], [
    ['L1', 'Single-file analysis only.', 'Smells that need knowledge of other files cannot be judged; RF011 never removes a `global using`.'],
    ['L2', 'Only C# is implemented.', 'GET /api/languages returns one entry.'],
    ['L3', 'Four rules are detection-only (RF004–RF007).', 'The user refactors these by hand following the advice.'],
    ['L4', 'Validation is not a proof of behavioural equivalence.', 'A fix is precondition-checked, semantically compared and compiler-validated; the code is never executed or tested by the system.'],
    ['L5', 'Unsafe-looking occurrences are reported but not fixed.', 'The system prefers a missed fix to a wrong fix; each refusal carries a reason.'],
    ['L6', 'No account administration.', 'Accounts cannot be edited, disabled or deleted through the application; there is no password reset.'],
    ['L7', 'Sign-out does not revoke the token.', 'A token stays valid until it expires after 60 minutes; there is no refresh token.'],
    ['L8', 'HTTP on the loopback interface, no HTTPS.', 'The system must not be exposed to a network in this configuration.'],
    ['L9', 'Analysis slots are counted per process.', 'The concurrency limit holds for one server process; multi-node operation is untested.'],
    ['L10', 'Operating scripts are Windows PowerShell.', 'Other operating systems are not supported out of the box.'],
    ['L11', 'Undo is batch-wise and last-in-first-out.', 'An arbitrary earlier fix cannot be undone on its own.'],
  ], { widths: [7, 40, 53] });

  // ------------------------------------------------------------------------------------------- 3 External Interfaces
  c.h1('3 External Interface Requirements');
  c.h2('3.1 User Interfaces');
  c.p('The user interface is a single-page application with a dark theme, a fixed navigation bar on the left and a header with the language switch and the account menu. It is rendered in the browser from static files served by the API. {{tbl:routes}} lists its pages; screenshots of every page are in Section 10.');
  c.table('routes', 'Pages of the user interface', ['Route', 'Page', 'Access', 'Purpose'], [
    ['/login', 'Sign in', 'Guest', 'Authentication (UC-02)'],
    ['/register', 'Create account', 'Guest', 'Registration (UC-01)'],
    ['/', 'Dashboard', 'Registered User', 'Statistics and recent analyses (UC-05)'],
    ['/analyzer', 'Analyzer (draft)', 'Registered User', 'Submission and analysis (UC-06, UC-07)'],
    ['/analyzer/:id', 'Analyzer (stored analysis)', 'Owner', 'Findings, apply, undo, download, delete (UC-08, UC-10, UC-12, UC-15, UC-16)'],
    ['/analyzer/:id/preview', 'Refactoring preview', 'Owner', 'Difference, fixes, validation (UC-09)'],
    ['/history', 'Analysis history', 'Registered User', 'List, search, open, delete (UC-13, UC-14, UC-15)'],
    ['/rules', 'Rule catalog', 'Registered User', 'Rule descriptions (UC-17)'],
    ['/admin/logs', 'Audit logs', 'Administrator', 'Audit trail (UC-18)'],
    ['any other', 'Not found', 'Any', 'Explains that the page does not exist'],
  ], { widths: [22, 22, 16, 40], mono: [0] });
  c.p('General interface requirements: every text comes from the translation files (NFR-031); every data view has loading, empty and error states (NFR-015); every control triggers a real operation (NFR-016); the editor and all fonts and icons are bundled with the application (NFR-024). Route guards hide pages from users who may not use them, but protection is enforced by the API (FR-007, FR-008, FR-009).');
  c.h2('3.2 Hardware Interfaces');
  c.p('The system has no hardware interface. It uses the keyboard, pointing device and display through the browser and the file system through the standard file dialog of the browser.');
  c.h2('3.3 Software Interfaces');
  c.table('software-interfaces', 'Software interfaces', ['Interface', 'Counterpart', 'Mechanism', 'Data exchanged'], [
    ['Database', `${schema.version}`, `EF Core ${packages['Microsoft.EntityFrameworkCore']} with Npgsql over TCP to localhost:${schema.port}; role ${schema.role} at run time`, 'Rows of the five application tables (Section 8)'],
    ['Compiler platform', `Microsoft.CodeAnalysis.CSharp ${packages['Microsoft.CodeAnalysis.CSharp']}`, 'In-process library calls from RefactorIQ.Languages.CSharp only', 'Source text in; syntax trees, symbols and diagnostics out'],
    ['Reference assemblies', 'Installed .NET runtime', 'Metadata references read once and cached (MetadataReferenceProvider)', 'Assembly metadata'],
    ['Browser', 'Chromium-based browser', 'Static files and JSON over HTTP', 'See Section 3.4'],
    ['Local file system (client)', 'Browser file dialog', 'File read in the browser; downloads as attachments', '.cs source files'],
    ['Secret store', '.NET User Secrets / environment variables', 'ASP.NET Core configuration', 'Connection strings, signing key, seed passwords'],
  ], { widths: [17, 22, 36, 25] });
  c.h2('3.4 Communication Interfaces');
  c.table('communication', 'Communication interfaces', ['Aspect', 'Specification'], [
    ['Protocol', 'HTTP/1.1 on http://localhost:5080 (AllowedHosts = localhost). No HTTPS in this local configuration.'],
    ['Message format', 'JSON (UTF-8) for requests and responses; text/plain attachments for downloads; application/problem+json for errors.'],
    ['Authentication', 'Authorization: Bearer <JWT>. HS256; issuer RefactorIQ; audience RefactorIQ.Client; lifetime 60 minutes; claims: subject (user id), name, role.'],
    ['Request size', 'At most 2 MB per request body (Kestrel limit); source text at most 200 000 characters.'],
    ['Error format', 'RFC 7807 problem details with the extension members code (stable error code) and traceId.'],
    ['Database protocol', `PostgreSQL wire protocol on localhost:${schema.port}, scram-sha-256 password authentication, listen_addresses = localhost.`],
    ['Cross-origin requests', 'A CORS policy for the Vite development server exists for development; in the delivered configuration the API serves the interface from the same origin.'],
  ], { widths: [22, 78], boldFirst: true });
  c.h2('3.5 REST API Interfaces');
  c.p('The API exposes seventeen application endpoints under `/api`, the health endpoint and the OpenAPI description. All endpoints except registration, sign-in, `/health` and the static files require a valid token. {{tbl:api-summary}} gives an overview; the complete catalogue with request and response types, status codes and related requirements is {{tbl:api-catalog}} in Appendix B. {{tbl:http-status}} defines the meaning of each status code in this API.');
  c.table('api-summary', 'Overview of the REST API', ['Controller', 'Route prefix', 'Endpoints', 'Responsibility'], [
    ['AuthController', '/api/auth', '3', 'Registration, sign-in, current user'],
    ['CatalogController', '/api/languages, /api/rules', '3', 'Languages, samples, rule catalogue'],
    ['AnalysesController', '/api/analyses', '6', 'Create, list, read, findings, delete, download'],
    ['RefactoringController', '/api/analyses/{id}/refactor', '3', 'Preview, apply, undo'],
    ['DashboardController', '/api/dashboard', '1', 'Statistics of the current user'],
    ['AdminLogsController', '/api/admin/logs', '1', 'Audit log (role Admin)'],
    ['(health checks)', '/health', '1', 'Readiness including the database'],
  ], { widths: [24, 30, 11, 35] });
  c.table('http-status', 'HTTP status codes used by the API', ['Status', 'Meaning in this API', 'Typical error codes'], [
    ['200 OK', 'Successful read, preview, apply or undo', '—'],
    ['201 Created', 'Account or analysis created', '—'],
    ['204 No Content', 'Analysis deleted', '—'],
    ['400 Bad Request', 'Invalid input', 'validation.failed, language.unsupported, analysis.source_empty, analysis.invalid_file_name, refactoring.invalid_selection'],
    ['401 Unauthorized', 'No valid token, or wrong credentials', 'auth.unauthenticated, auth.invalid_credentials, auth.account_disabled'],
    ['403 Forbidden', 'Authenticated, but the role is insufficient', 'auth.forbidden'],
    ['404 Not Found', 'Unknown or foreign resource', 'analysis.not_found, refactoring.no_refactored_code, server.not_found'],
    ['408 Request Timeout', 'Analysis time limit exceeded', 'analysis.timeout'],
    ['409 Conflict', 'State does not allow the operation, or outdated data', 'auth.username_taken, auth.email_taken, refactoring.unavailable, refactoring.nothing_to_undo, refactoring.stale_preview, concurrency.conflict'],
    ['413 Content Too Large', 'Source or body too large', 'analysis.source_too_large'],
    ['422 Unprocessable Content', 'Source too deeply nested', 'analysis.too_complex'],
    ['429 Too Many Requests', 'All analysis slots busy', 'analysis.busy'],
    ['500 Internal Server Error', 'Unexpected failure; no details disclosed', 'server.unexpected'],
  ], { widths: [22, 34, 44] });

  require('./content-requirements.js')(c, facts);
  require('./content-design.js')(c, facts);
  require('./content-verification.js')(c, facts);

  return {
    title: 'RefactorIQ — Software Requirements Specification',
    author: 'Selim Bahadır Köksal',
    university: 'Başkent University',
    department: 'Department of Computer Engineering',
    course: 'Software Engineering',
    product: 'RefactorIQ',
    subtitle: 'Automated Source Code Analysis and Refactoring System',
    date: 'December 2026',
    fields: [
      ['Student Name', 'Selim Bahadır Köksal'],
      ['Student ID', '[TO BE PROVIDED]'],
      ['Instructor', '[TO BE PROVIDED]'],
      ['Document Version', VERSION],
      ['Academic Year', '2026–2027'],
    ],
    cover: [
      '**BAŞKENT UNIVERSITY**  ', 'Department of Computer Engineering  ', 'Software Engineering', '',
      '# SOFTWARE REQUIREMENTS SPECIFICATION', '## RefactorIQ', '*Automated Source Code Analysis and Refactoring System*', '',
      '| | |', '|---|---|', '| Student Name | Selim Bahadır Köksal |', '| Student ID | [TO BE PROVIDED] |', '| Instructor | [TO BE PROVIDED] |', `| Document Version | ${VERSION} |`, '| Academic Year | 2026–2027 |', '',
    ],
  };
};
