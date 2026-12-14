// Sections 4 - 6 of the RefactorIQ SRS: functional requirements, non-functional requirements, use case model.
// The requirement and use case data live in requirements.js and usecases.js; this file only lays them out.
'use strict';

module.exports = function requirementSections(c) {
  const { requirements, useCases, actors } = c;
  const bookmark = (id) => id.replace('-', '_');
  const list = (items) => (items.length ? items.join(', ') : '—');
  const numbered = (items) => items.map((item, index) => `${index + 1}. ${item}`);

  // ------------------------------------------------------------------------------------------- 4 Functional
  c.h1('4 Functional Requirements');
  c.p(`This section specifies the ${requirements.functional.length} functional requirements of RefactorIQ in ${requirements.functionalSections.length} groups. Each requirement is presented as a table with the same twelve fields: identifier, name, description, actor, preconditions, input, expected behaviour, output, exception conditions, priority, acceptance criteria and related use cases. The implementing components, verification methods and tests of every requirement are listed in the traceability matrix ({{tbl:rtm-fr}}).`);
  for (const [id, name, intro] of requirements.functionalSections) {
    c.h2(`${id} ${name}`);
    if (intro) c.p(intro);
    for (const requirement of requirements.functional.filter((item) => item.sec === id)) {
      c.card(`${requirement.id}  ${requirement.name}`, bookmark(requirement.id), [
        ['Requirement ID', requirement.id, 'Priority', requirement.prio],
        ['Name', requirement.name],
        ['Description', requirement.d],
        ['Actor', requirement.actor],
        ['Preconditions', requirement.pre],
        ['Input', requirement.input],
        ['Expected behavior', requirement.behavior],
        ['Output', requirement.output],
        ['Exception conditions', requirement.exc],
        ['Acceptance criteria', requirement.acc],
        ['Related use case', list(requirement.uc)],
      ]);
    }
  }

  // ------------------------------------------------------------------------------------------- 5 Non-functional
  c.h1('5 Non-Functional Requirements');
  c.p(`This section specifies the ${requirements.nonFunctional.length} non-functional requirements. Every requirement has a measurable criterion. The numeric limits are the values configured in the delivered system (class \`AnalysisOptions\` and \`Program.cs\`); where the project has not measured a quantity, no value is invented and the criterion is stated as an observable property instead. {{tbl:limits}} collects the configured limits to which several requirements refer.`);
  c.table('limits', 'Configured limits of the delivered system', ['Limit', 'Value', 'Effect when exceeded', 'Requirement'], [
    ['Maximum source length', '200 000 characters', 'HTTP 413 analysis.source_too_large', 'FR-017, NFR-002, NFR-030'],
    ['Maximum request body', '2 MB', 'HTTP 413', 'NFR-002'],
    ['Analysis time limit', '15 seconds', 'HTTP 408 analysis.timeout', 'FR-066, NFR-001'],
    ['Concurrent analyses', '4 per server process', 'HTTP 429 analysis.busy', 'FR-066, NFR-020'],
    ['Maximum bracket nesting of the text', '500 levels, checked before parsing', 'HTTP 422 analysis.too_complex', 'FR-067, NFR-011'],
    ['Maximum depth of the syntax tree', '250 levels, checked after parsing', 'HTTP 422 analysis.too_complex', 'FR-067, NFR-011'],
    ['Maximum stored findings', '2 000 per analysis', 'List truncated and flagged', 'NFR-030'],
    ['Fixed-point passes', '10', 'Result returned with the flag "fixed point not reached"', 'NFR-035'],
    ['Token lifetime', '60 minutes (clock skew 30 seconds)', 'HTTP 401', 'FR-006, NFR-005'],
    ['Page size, history', '20 by default, at most 100', 'Clamped to the maximum', 'FR-048'],
    ['Page size, audit log', '50 by default, at most 200', 'Clamped to the maximum', 'FR-055'],
    ['Rule thresholds', 'Long Method > 30 meaningful lines; Long Parameter List > 4; Deep Nesting > 3; Magic Number: every literal except \u22121, 0, 1', 'A finding is reported', 'FR-024, FR-025, FR-027'],
  ], { widths: [22, 27, 31, 20] });
  for (const [id, name] of requirements.nonFunctionalSections) {
    c.h2(`${id} ${name}`);
    for (const requirement of requirements.nonFunctional.filter((item) => item.sec === id)) {
      c.card(`${requirement.id}  ${requirement.name}`, bookmark(requirement.id), [
        ['Requirement ID', requirement.id, 'Category', name],
        ['Requirement', requirement.d],
        ['Measurable criterion', requirement.measure],
        ['Verification', `${requirement.method} — ${requirement.status}`],
      ]);
    }
  }

  // ------------------------------------------------------------------------------------------- 6 Use cases
  c.h1('6 Use Case Model');
  c.p(`The use case model describes the system from the outside: who uses it and for what. It contains ${actors.length} actors and ${useCases.length} use cases. Every use case is linked to the functional requirements that realise it, and every functional requirement names its use cases; the generator of this document checks that both directions agree.`);
  c.h2('6.1 System Actors');
  c.table('actors', 'System actors', ['Actor', 'Type', 'Description', 'Realisation in the system'], actors.map((actor) => [actor.id, actor.kind, actor.description, actor.realisation]), { widths: [15, 14, 38, 33], boldFirst: true });
  c.p('The actor **Administrator** specialises **Registered User**: an administrator inherits every use case of a registered user. The **PostgreSQL DBMS** is a supporting actor of every use case that reads or writes stored data and is therefore not drawn with individual associations in the diagram.');
  c.h2('6.2 Use Case Diagram');
  c.p('{{fig:use-case}} shows the actors, the system boundary and the use cases. *Analyze Source Code* includes *Submit Source Code*; *Preview Refactoring* and *Apply Automatic Refactoring* include *Validate Refactored Code*, which never occurs on its own; *Search Analysis History* extends *View Analysis History*.');
  c.figure('use-case', 'UML use case diagram of RefactorIQ', 'Diagrams/d02-use-case.png', { width: 100, maxHeight: 205 });
  c.h2('6.3 Detailed Use Case Specifications');
  for (const useCase of useCases) {
    const relations = [];
    if (useCase.includes) relations.push(`Includes ${list(useCase.includes)}`);
    if (useCase.extends) relations.push(`Extends ${list([].concat(useCase.extends))}`);
    if (useCase.included) relations.push('Included use case: it is always started by another use case');
    c.card(`${useCase.id}  ${useCase.name}`, bookmark(useCase.id), [
      ['Use case ID', useCase.id, 'Primary actor', useCase.actor],
      ['Name', useCase.name],
      ['Supporting actors', useCase.supporting || '—'],
      ['Description', useCase.description],
      ['Trigger', useCase.trigger],
      ['Preconditions', useCase.pre],
      ['Main success scenario', numbered(useCase.main)],
      ['Alternative flows', useCase.alt.length ? useCase.alt : '—'],
      ['Exception flows', useCase.exc.length ? useCase.exc : '—'],
      ['Postconditions', useCase.post],
      ['Related requirements', list(useCase.frs)],
      ...(relations.length ? [['Relationships', relations.join('. ') + '.']] : []),
    ]);
  }
  c.h2('6.4 Actor–Use Case Matrix');
  c.p('In {{tbl:actor-matrix}}, **P** marks the primary actor of a use case, **I** an actor who can perform it by inheritance or as an additional initiator, and **S** a supporting actor.');
  c.table('actor-matrix', 'Actor–use case matrix', ['Use case', ...actors.map((actor) => actor.id)], useCases.map((useCase) => [
    `${useCase.id} ${useCase.name}`,
    ...actors.map((actor) => {
      if (actor.id === useCase.actor) return 'P';
      if (useCase.actors.includes(actor.id)) return 'I';
      if (actor.id === 'Administrator' && useCase.actors.includes('Registered User')) return 'I';
      if (useCase.supporting && useCase.supporting.includes(actor.id)) return 'S';
      return '—';
    }),
  ]), { widths: [40, 12, 17, 15, 16] });
};
