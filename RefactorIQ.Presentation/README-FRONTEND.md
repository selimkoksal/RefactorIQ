# RefactorIQ.Presentation — frontend guide

React 19 + TypeScript 6 + Vite 8 single-page app. It talks to `RefactorIQ.WebApi` over HTTP only
(same origin; the dev server proxies `/api`, `/health`, `/swagger` to `http://localhost:5080`).
Read this file before changing a page or a shared component.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 (strict port) |
| `npm run build` | `tsc -b && vite build` → `dist/` (fails if the output mentions a CDN host) |
| `npm run lint` | ESLint + `scripts/check-i18n.mjs` (EN/TR key parity) |
| `npm run typecheck` | `tsc -b --noEmit` |
| `npm run preview` | Serves `dist/` on port 5173 with the same proxy |
| `npm run e2e` | `playwright test` — the tests and their config belong in `e2e/`; they are not part of this folder yet |

## Folder layout (`src/`)

```
app/         App.tsx (providers), router.tsx (route table), paths.ts (URLs), testIds.ts (all data-testid values)
api/         http.ts (the only fetch), types.ts (DTO mirror), errorCodes.ts, auth.ts, analyses.ts, catalog.ts, dashboard.ts, admin.ts
auth/        AuthContext.ts (useAuth), AuthProvider.tsx, sessionStore.ts, ProtectedRoute, GuestRoute, RequireRole, redirect.ts
i18n/        index.ts (init + changeUiLanguage), languages.ts, useLabels.ts, locales/{en,tr}/<namespace>.json
components/
  layout/    AppShell, Sidebar, TopBar, LanguageSwitcher, UserMenu, AuthLayout, PageHeader
  ui/        Button, LinkButton, Badge, SeverityBadge, Card, Spinner, EmptyState, ErrorState, Toast, Modal,
             ConfirmDialog, Pagination, Select, TextField, DataTable   (import all from 'components/ui')
  editor/    monacoSetup.ts, CodeEditor, DiffViewer, markers.ts (markers + ranges), reveal.ts (select and mark a range)
hooks/       useAsync, useAction, useDebouncedValue, useDocumentTitle, useFailureToast
utils/       format.ts (dates/numbers), download.ts (saveBlob), cx.ts (class names)
pages/       <Name>/<Name>Page.tsx — one folder per page; pages.module.css has the shared `.page` wrapper
styles/      tokens.css (design tokens), global.css (reset, focus ring, .sr-only)
```

## Pages

| Route | Page | Folder (`src/pages/`) | API functions it calls |
|---|---|---|---|
| `/login` | `LoginPage` | `Login/` | `useAuth().login` |
| `/register` | `RegisterPage` | `Register/` | `useAuth().register` |
| `/` | `DashboardPage` | `Dashboard/` | `getDashboard` |
| `/analyzer`, `/analyzer/:id` | `AnalyzerPage` | `Analyzer/` | `getLanguages`, `getSamples`, `createAnalysis`, `getAnalysis`, `applyRefactoring`, `undoRefactoring`, `deleteAnalysis`, `downloadAnalysis` |
| `/analyzer/:id/preview` | `RefactorPreviewPage` | `RefactorPreview/` | `getAnalysis`, `previewRefactoring`, `applyRefactoring` |
| `/history` | `HistoryPage` | `History/` | `listAnalyses`, `getAnalysis` (for the version), `deleteAnalysis` |
| `/rules` | `RuleCatalogPage` | `RuleCatalog/` | `getLanguages`, `getRules` |
| `/admin/logs` (Admin) | `AdminLogsPage` | `AdminLogs/` | `getAuditLogs` |
| `*` | `NotFoundPage` | `NotFound/` | — |

`/login` and `/register` render inside `GuestRoute` → `AuthLayout`; everything else inside `ProtectedRoute` →
`AppShell` (sidebar + top bar), so the not-found page is only seen by a signed-in user (others go to `/login`).

How the larger pages are split:

- `Analyzer/` — `AnalyzerPage` loads the languages; `AnalyzerWorkspace` composes the screen. State lives in three
  hooks: `useAnalyzerWorkspace` (draft vs. saved analysis, decided by the address), `useAnalysisEntry` (the saved
  analysis for the id in the address) and `useAnalysisActions` (apply, undo, delete, download). `analyzerModel.ts`
  and `sourceFile.ts` hold the plain functions (limits, summary numbers, reading an uploaded file). Sub-folders:
  `toolbar/` (language, file name, sample, upload, Analyze), `summary/` (numbers + source notice), `actions/`
  (action bar + result of the last apply/undo), `editors/` (original / refactored / diff), `findings/` (filter,
  cards), `refactoring/` (pieces shared with the preview page: `FixList`, `ValidationStages`, `DiagnosticList`,
  `fixSelection.ts`, `operationOutcome.ts`, `useOutcomeToast.ts`, `tones.ts`).
  `/analyzer` and `/analyzer/:id` use the same route element on purpose: the page instance survives the move from
  draft to saved analysis, so the analysis returned by `POST /api/analyses` is shown without a second request.
- `RefactorPreview/` — `RefactorPreviewPage` validates the address (`?mode=all` or `?smells=1,2`), `PreviewContent`
  loads the analysis and the preview and applies it, `PreviewSummary` shows the numbers. It imports the shared
  pieces from `Analyzer/refactoring/`. After "Apply" the result travels to the analyzer page in router state.
- `Login/` also owns what both auth pages share (`AuthCard`, `FormAlert`, `PasswordField`, `validation.ts`,
  `useServerErrors.ts`); `Register/` imports them from there.

## Writing a page

- The file is `src/pages/<Name>/<Name>Page.tsx` and must keep its **default export** — `app/router.tsx`
  loads pages with `React.lazy`, so each page is its own chunk (Monaco stays out of the first load).
- Keep `data-testid={testIds.pages.<name>}` on the root element and start with `<PageHeader title=… />`
  (renders the `<h1>` and sets the browser tab title).
- Split a page into small components inside its own folder; give each its own `*.module.css`.
- Routes: `/login`, `/register` (public, inside `AuthLayout`: a centred 420px column) · `/`, `/analyzer`,
  `/analyzer/:id`, `/analyzer/:id/preview`, `/history`, `/rules`, `/admin/logs` (Admin), `*` (inside `AppShell`).
  Build links with `paths` from `app/paths.ts` (`paths.analysis(id)`, `paths.preview(id)`, …).
- Login/Register: just call `useAuth().login(...)` / `.register(...)`. `GuestRoute` redirects as soon as the
  session exists (back to the page the user originally asked for) — do not navigate yourself.

## Styling

- Plain CSS modules + the custom properties in `styles/tokens.css`. No raw colours or pixel font sizes in
  component CSS: use `var(--color-*)`, `var(--space-*)`, `var(--text-*)`, `var(--radius-*)`.
- Surfaces: `--color-bg` (page) → `--color-surface-1` (cards, sidebar) → `-2` (inputs, popovers) → `-3` (hover).
  Text: `--color-text`, `-muted`, `-subtle`. One accent: `--color-accent` (text/icons), `--color-accent-strong`
  (filled buttons), `--color-accent-soft` (selected background). Semantic: `--color-success|warning|danger|info`.
  Severity: `--color-severity-info|low|medium|high`.
- Soft tinted backgrounds: `color-mix(in srgb, var(--tone) 13%, transparent)` (see `Badge.module.css`).
- Fonts: Inter (`--font-ui`), JetBrains Mono (`--font-mono`), bundled via `@fontsource` in `main.tsx`.
- Focus ring is global (`:focus-visible`); do not remove outlines. Use `.sr-only` for screen-reader-only text.
- Do not use `text-transform: uppercase` (with `lang="tr"` it turns "i" into "İ", also in English terms).
- Class names: `cx(styles.a, condition && styles.b)` from `utils/cx.ts`.
- Layout must work down to ~1100px wide (the sidebar collapses to icons below 1180px).

## UI components (`import { … } from '../../components/ui'`)

Every component takes an optional `testId` (rendered as `data-testid`).

| Component | Props |
|---|---|
| `Button` | `variant?: 'primary'｜'secondary'｜'ghost'｜'danger'` (default secondary), `size?: 'sm'｜'md'`, `loading?`, `icon?` (lucide element), `fullWidth?`, plus all `<button>` props. `type` defaults to `button`. Icon-only buttons need `aria-label`. |
| `LinkButton` | `to`, `variant?`, `size?`, `icon?`, `fullWidth?`, `title?`, `aria-label?`, `children?` — a router `<Link>` styled as a button. Without children it is an icon-only link and needs `aria-label`. |
| `Badge` | `tone?: 'neutral'｜'accent'｜'success'｜'warning'｜'danger'｜'info'｜'low'｜'medium'｜'high'`, `dot?`, `title?`, `children` |
| `SeverityBadge` | `severity` — translated label (`enums:severity.*`) in the severity colour |
| `Card` | `title?`, `subtitle?`, `actions?`, `padded?` (default true; false for tables/editors), `className?`, `children` |
| `Spinner` | `size?: 'sm'｜'md'｜'lg'`, `label?` (default "Loading…"), `block?` (centred loading state), `decorative?` |
| `EmptyState` | `title`, `description?`, `icon?`, `action?` |
| `ErrorState` | `error?` (anything caught; translated), `message?`, `title?`, `onRetry?` (shows "Try again"). Shows the trace id when present. |
| `Modal` | `open`, `title`, `onClose`, `footer?`, `size?: 'sm'｜'md'｜'lg'`, `dismissible?`, `children` — native `<dialog>` (focus trap, Esc, backdrop) |
| `ConfirmDialog` | `open`, `title`, `message`, `confirmLabel`, `cancelLabel?`, `tone?: 'primary'｜'danger'`, `busy?`, `onConfirm`, `onCancel` |
| `Pagination` | `page` (1-based), `pageSize`, `totalCount`, `onPageChange(page)`, `disabled?` — renders nothing for 0 items |
| `Select<T extends string>` | `label`, `value`, `options: {value,label,disabled?}[]`, `onChange(value)`, `hideLabel?`, `disabled?`, `name?`, `id?`, `className?` |
| `TextField` | `label`, `value`, `onChange(value)`, `error?`, `hint?`, `hideLabel?`, `trailing?` (a control shown inside the right edge of the input, e.g. the show-password button), plus all `<input>` props (`type`, `required`, `autoComplete`, `placeholder`, …) |
| `DataTable<T>` | `caption` (screen-reader text), `columns: {id, header, cell(row), align?, width?}[]`, `rows`, `rowKey(row)`, `rowTestId?(row)`, `onRowClick?(row)` (mouse shortcut — clicks on links, buttons and inputs inside the row are ignored; keep a real link in the row for keyboard users), `busy?` (dims the rows and sets `aria-busy` while a reload runs), `dense?` (tighter cells for tables with many columns) |
| `PageHeader` (layout) | `title`, `description?`, `actions?` |

Standard data-loading pattern (loading / error / empty / content):

```tsx
const load = useCallback((signal: AbortSignal) => listAnalyses({ page, search }, signal), [page, search]);
const { data, error, isLoading, reload } = useAsync(load, { keepPreviousData: true });

if (error) return <ErrorState error={error} onRetry={reload} />;
if (!data) return <Spinner block />;                       // first load
if (data.items.length === 0) return <EmptyState title={t('history:empty.title')} />;
return <DataTable … busy={isLoading} />;                   // the old rows stay, dimmed, while the next page loads
```

## Hooks

- `useAsync(load, { keepPreviousData? })` → `{ data, error, isLoading, reload, setData }`. `load` receives an
  `AbortSignal`; wrap it in `useCallback` — a new identity means "load again". `data` is kept while `reload()`
  runs and cleared when `load` changes; with `keepPreviousData: true` (paged or filtered lists) the previous
  result stays until the next one arrives. `setData(value)` stores a value without a request.
- `useAction(fn)` → `{ run(...args), isRunning }` for button-triggered operations. `run` rejects with the
  original error, so wrap it in `try/catch`.
- `useFailureToast()` → `report(error): boolean` — the one place that decides how a failed operation on an
  analysis is announced. It shows the translated toast and returns `true` when the data on screen is out of
  date and must be reloaded (409 `concurrency.conflict` / `refactoring.stale_preview`, or 404). Analyzer,
  preview and history all use it, so a 409 looks and behaves the same everywhere.
- `useDebouncedValue(value, delayMs = 300)` for search inputs. `useDocumentTitle(title)` (PageHeader calls it).

## Editor components (`components/editor`)

Monaco is bundled locally. **Never import `monaco-editor` directly** — import `monaco` from
`components/editor/monacoSetup` if you need the API (it installs the worker, the `refactoriq-dark` theme and
`loader.config({ monaco })`). Only pages that import these components load the Monaco chunk.

- `CodeEditor`: `value`, `onChange?(value)`, `language?` (use `LanguageDto.editorLanguageId`), `readOnly?`,
  `markers?: EditorMarker[]` (memoise! — they are also shown in read-only editors), `revealRange?: EditorRange | null`
  (selects the range, scrolls it into view and marks its first line; a new object reveals again, `null` removes
  the mark), `height?` (default `'100%'` — the parent needs a height), `bordered?` (default true), `ariaLabel?`, `testId?`.
- `DiffViewer`: `original`, `modified`, `language?`, `sideBySide?` (default true), `revealOriginalRange?: EditorRange | null`
  (same as `revealRange`, on the original side), `height?`, `bordered?`, `ariaLabel?`, `testId?`. Read-only.
- `markers.ts`: `EditorRange { startLine, startColumn, endLine, endColumn }`,
  `EditorMarker extends EditorRange { message, severity: 'error'|'warning'|'info'|'hint', code? }`,
  `smellRange(smell)`, `diagnosticRange(diagnostic)`, `smellToMarker(smell, translatedMessage)`,
  `diagnosticToMarker(diagnostic)`. Positions are 1-based like the API.
  Findings always refer to `originalCode`, so only put smell markers and ranges on an editor showing the original code.
- `reveal.ts` (`revealRange(editor, range)`, `clearReveal(editor)`) is what both components call; pages do not
  need the Monaco editor instance.

## API layer (`api/`)

All HTTP goes through `http` in `api/http.ts` (adds `Authorization: Bearer`, JSON, error mapping). Pages call the
typed functions; each takes an optional trailing `signal`:

- `auth.ts`: `register(req)`, `login(req)`, `getCurrentUser()` — pages use `useAuth()` instead.
- `analyses.ts`: `createAnalysis(req)`, `listAnalyses({page,pageSize,search})`, `getAnalysis(id)`,
  `deleteAnalysis(id, version)`, `previewRefactoring(id, {mode, smellIds, expectedVersion})`,
  `applyRefactoring(id, {mode, smellIds, expectedVersion, previewHash?})`, `undoRefactoring(id, expectedVersion)`,
  `downloadAnalysis(id, 'original'|'refactored')` → `{ blob, fileName }` (save with `saveBlob` from `utils/download.ts`).
- `catalog.ts`: `getLanguages()`, `getSamples(languageId)`, `getRules(language)`.
- `dashboard.ts`: `getDashboard()`. `admin.ts`: `getAuditLogs({page,pageSize,action,userName})`.
- `types.ts` mirrors the C# DTOs (camelCase, enums as string unions, dates as ISO strings). Two enums are also
  exported as value lists because the UI enumerates them: `SEVERITIES` and `AUDIT_ACTIONS`.
- Only functions that a page calls exist here. `GET /api/analyses/{id}/smells` has no client function: the
  analyzer filters the findings that `AnalysisDetailDto` already contains.

Applying fixes: the analyzer screen sends **one** `apply` request with `expectedVersion` and no `previewHash`
(the user confirmed no preview there). The preview page sends `expectedVersion` **and** the `previewHash` of
the preview it showed, so the server rejects the request (409 `refactoring.stale_preview`) if it would now
apply something else. Results are always taken from the response; the client never computes code.

Errors: every failure is an `ApiError { status, code, detail, title, traceId, errors, sessionEnded }`.
`status` is 0 and `code` is `generic.network` when the server cannot be reached. Helpers: `isApiError(e)`,
`isAbortError(e)`, `isStaleStateError(e)` (409 `concurrency.conflict` / `refactoring.stale_preview`), and the
`ErrorCodes` constants in `api/errorCodes.ts`. A 401 on a request that carried a token signs the user out and
shows a "session expired" toast automatically.

```tsx
const reportFailure = useFailureToast();
const showOutcome = useOutcomeToast();                      // "Fixes applied: 2, rejected: 1" / "No changes"

async function handleApply(selection: FixSelection) {
  try {
    const result = await applyRefactoring(analysis.id, { ...selection, expectedVersion: analysis.version });
    setData(result.analysis);                               // the server's answer replaces what is on screen
    showOutcome(toOutcome('apply', result));
  } catch (error) {
    if (reportFailure(error)) reload();                     // 409 / 404 → load the latest state
  }
}
```

`useToast()` → `{ success(msg), info(msg), warning(msg), error(msg), apiError(error) }`. The object is stable.
`apiError` ignores aborted requests and the 401 that already ended the session.

Never show a validation result the backend did not send: render `ValidationReportDto` stages with
`enumLabel('validationStatus', value)` exactly as received (`Passed | Failed | NotRun | Unavailable`).

## Auth

`useAuth()` → `{ user, isAuthenticated, isAdmin, login(req), register(req), logout() }`. The session
(`token`, `expiresAtUtc`, `user`) is stored in `localStorage['refactoriq.session']`; the user is refreshed from
`GET /api/auth/me` on start. `ProtectedRoute` → `/login`; `RequireRole role="Admin"` shows "Access denied".
Route guards are a convenience — the API enforces authentication, roles and ownership.

## i18n

- Languages: `en` (default) and `tr`; choice stored in `localStorage['refactoriq.uiLanguage']`; `<html lang>` follows.
- One namespace per file in `i18n/locales/{en,tr}/`: `common`, `errors`, `reasons`, `rules`, `enums` (foundation)
  for texts shared by several pages or driven by the backend, and one per page: `auth` (login + register),
  `dashboard`, `analyzer` (analyzer + preview), `history`, `catalog` (rule catalog), `admin` (audit log).
  All are registered in `i18n/index.ts`; `common` is the default namespace.
- In components: `const { t } = useTranslation();` then `t('actions.cancel')` (common) or `t('history:table.caption')`.
  **No user-visible literal strings in components** — including `aria-label`, `title`, `placeholder`.
- EN and TR must have identical files, keys and `{{placeholders}}`; `npm run lint` fails otherwise and prints the
  differences. Empty strings are rejected too.
- Technical terms (code smell, refactoring, diff) may stay English in Turkish text.
- `common` holds: `app.*`, `nav.*`, `pages.*` (page titles), `actions.*` (apply, back, cancel, clear, close,
  dismiss, refresh, retry, signOut, undo), `labels.*` (table and field labels used on several pages), `states.*`,
  `pagination.*`, `toast.*` (`noChanges`, `conflictReloaded`, `stalePreviewReloaded`, `sessionExpired`,
  `analysisDeleted`), `deleteAnalysis.*` (the confirmation shown by analyzer and history), `language.*`,
  `userMenu.*`, `editor.*`, `notFound.*`, `forbidden.*`. Keys that no component uses are removed, not kept "for later".
- Keys built at run time (keep them when cleaning up): `nav.<item>`, `auth:validation.<issue>`,
  `auth:register.conflict.<field>`, `admin:entityTypes.<EntityType>`, and everything in `errors`, `reasons`,
  `rules` and `enums`.

Backend-driven texts are translated by key with a fallback to the backend's English text. Use
`useLabels()` from `i18n/useLabels.ts` — do not build these keys by hand:

| Helper | Key pattern | Fallback |
|---|---|---|
| `errorMessage(error)` | `errors:<code>` — nested by the dots: `errors.json → { "auth": { "invalid_credentials": … } }`; client-side codes live under `generic.*` | `error.detail` → `error.title` → `errors:generic.unknown` |
| `reason(code, fallback?)` | `reasons:<ReasonCode>` (`notFixableReason`, `failureReason`, `FixResultDto.reasonCode`) | `fallback` → the code |
| `ruleText(ruleId, field, fallback)` | `rules:<RuleId>.<name｜description｜rationale｜suggestion｜detection>` | the `RuleDto` / `CodeSmellDto` text you pass |
| `smellMessage(smell)` | `rules:<RuleId>.message` interpolated with `smell.messageArgs` | `smell.description` (also when an argument is missing) |
| `ruleSafetyCondition(ruleId, index, fallback)` | `rules:<RuleId>.safety.<index>` for `RuleDto.safetyConditions[index]` — used only while the English sentence at that index equals the backend sentence, so a reworded or reordered condition is never shown with an outdated translation | the backend text |
| `ruleParameter(name)` | `rules:parameters.<name>` for keys of `RuleDto.parameters` | the name |
| `enumLabel(group, value)` | `enums:<group>.<value>`; groups: `severity`, `category`, `analysisStatus`, `sourceStatus`, `smellStatus`, `suggestionKind`, `refactoringStatus`, `validationStatus` (incl. `NotValidated`, `NotRun`, `Unavailable`), `fixStatus`, `diagnosticLevel`, `auditAction`, `role`, `language` (language ids such as `csharp` in lists) | the raw value |

Formatting: `formatDateTime(iso)` and `formatNumber(n)` from `utils/format.ts` use `Intl` with the
current interface language (call them during render of a component that uses `useTranslation`).

## Test ids

All `data-testid` values come from `src/app/testIds.ts` — never write the string inline. Convention: kebab-case,
prefixed by area (`analyzer-apply-all`); repeated items are functions (`testIds.history.row(id)` → `history-row-42`).
Sections: `layout`, `nav`, `languageSwitcher`, `userMenu`, `ui` (defaults of shared components), `pages` (page
roots), then one section per page: `login`, `register`, `dashboard`, `analyzer`, `preview`, `history`, `rules`,
`adminLogs`, `notFound`. Add a new id to the section of its page; remove an id when its element is removed.
Shared components have defaults (`toast-success|info|warning|error`, `confirm-dialog`, `confirm-accept`,
`confirm-cancel`, `error-state`, `error-retry`, `empty-state`, `spinner`, `pagination-*`, `code-editor`,
`diff-viewer`); pass `testId` to override when a page shows more than one. The string values are the contract
with the Playwright tests — renaming a key is free, changing a value is not.

## Lint rules worth knowing

- `@typescript-eslint/strict`: no `any`, no non-null `!`. `noUncheckedIndexedAccess` is on: `array[i]` may be `undefined`.
- `eslint-plugin-react-hooks` 7: do not call `setState` synchronously inside an effect body (derive during
  render, or set it in an async callback) and do not read/write `ref.current` during render.
- `react-refresh/only-export-components`: a `.tsx` file exports components only — put hooks, contexts and
  constants in a `.ts` file next to it.
- `console.log` is an error (`console.warn` / `console.error` are allowed).

## Offline rule

Nothing is fetched from a CDN. Fonts come from `@fontsource`, icons from `lucide-react`, Monaco from
`monaco-editor`. The `offlineGuard` plugin in `vite.config.ts` removes the unused default CDN address inside
`@monaco-editor/loader` and fails the build if any emitted `.js/.css/.html` mentions a known CDN host.

Monaco is loaded only by the analyzer and preview pages (lazy chunks). Its chunk is the large
`dist/assets/useOutcomeToast-*.js` — the bundler names a shared chunk after the first module in it — and the
editor worker is emitted as `dist/assets/editor.worker-*.js`. The other `*.worker-*.js` files (css, html, json,
ts) are emitted because the `monaco-editor` package references them; the app never starts them
(`monacoSetup.ts` only creates the base editor worker).
