# RefactorIQ.Presentation — frontend guide

React 19 + TypeScript 6 + Vite 8 single-page app. It talks to `RefactorIQ.WebApi` over HTTP only
(same origin; the dev server proxies `/api`, `/health`, `/swagger` to `http://localhost:5080`).
Read this file before writing a page.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 (strict port) |
| `npm run build` | `tsc -b && vite build` → `dist/` (fails if the output mentions a CDN host) |
| `npm run lint` | ESLint + `scripts/check-i18n.mjs` (EN/TR key parity) |
| `npm run typecheck` | `tsc -b --noEmit` |
| `npm run preview` | Serves `dist/` on port 5173 with the same proxy |
| `npm run e2e` | `playwright test` (tests live in `e2e/`, not written yet) |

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
  editor/    monacoSetup.ts, CodeEditor, DiffViewer, markers.ts
hooks/       useAsync, useAction, useDebouncedValue, useDocumentTitle
utils/       format.ts (dates/numbers), download.ts (saveBlob), cx.ts (class names)
pages/       <Name>/<Name>Page.tsx — one folder per page; pages.module.css has the shared `.page` wrapper
styles/      tokens.css (design tokens), global.css (reset, focus ring, .sr-only)
```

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
| `LinkButton` | `to`, `variant?`, `size?`, `icon?`, `fullWidth?`, `children` — a router `<Link>` styled as a button. `buttonClassName({variant,size})` is available for other elements. |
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
| `TextField` | `label`, `value`, `onChange(value)`, `error?`, `hint?`, `hideLabel?`, plus all `<input>` props (`type`, `required`, `autoComplete`, `placeholder`, …) |
| `DataTable<T>` | `caption` (screen-reader text), `columns: {id, header, cell(row), align?, width?}[]`, `rows`, `rowKey(row)`, `rowTestId?(row)` |
| `PageHeader` (layout) | `title`, `description?`, `actions?` |

Standard data-loading pattern (loading / error / empty / content):

```tsx
const load = useCallback((signal: AbortSignal) => listAnalyses({ page, search }, signal), [page, search]);
const { data, error, isLoading, reload } = useAsync(load);

if (error) return <ErrorState error={error} onRetry={reload} />;
if (!data) return <Spinner block />;                       // first load
if (data.items.length === 0) return <EmptyState title={t('history:empty.title')} />;
return <DataTable … />;                                    // `isLoading` is true again while reloading
```

## Hooks

- `useAsync(load)` → `{ data, error, isLoading, reload, setData }`. `load` receives an `AbortSignal`; wrap it in
  `useCallback` — a new identity means "load again". `data` is kept while reloading and cleared when `load`
  changes. `setData(value)` stores a value without a request (e.g. the `analysis` returned by apply/undo).
- `useAction(fn)` → `{ run(...args), isRunning }` for button-triggered operations. `run` rejects with the
  original error, so wrap it in `try/catch`.
- `useDebouncedValue(value, delayMs = 300)` for search inputs. `useDocumentTitle(title)` (PageHeader calls it).

## Editor components (`components/editor`)

Monaco is bundled locally. **Never import `monaco-editor` directly** — import `monaco` from
`components/editor/monacoSetup` if you need the API (it installs the worker, the `refactoriq-dark` theme and
`loader.config({ monaco })`). Only pages that import these components load the Monaco chunk.

- `CodeEditor`: `value`, `onChange?(value)`, `language?` (use `LanguageDto.editorLanguageId`), `readOnly?`,
  `markers?: EditorMarker[]` (memoise!), `revealLine?` (1-based: scrolls there and highlights the line),
  `revealKey?` (change it to reveal the same line again), `height?` (default `'100%'` — the parent needs a
  height), `bordered?` (default true), `ariaLabel?`, `testId?`.
- `DiffViewer`: `original`, `modified`, `language?`, `sideBySide?` (default true), `height?`, `bordered?`,
  `ariaLabel?`, `testId?`. Read-only.
- `markers.ts`: `EditorMarker { startLine, startColumn, endLine, endColumn, message, severity: 'error'|'warning'|'info'|'hint', code? }`,
  `smellToMarker(smell, translatedMessage)`, `diagnosticToMarker(diagnostic)`. Positions are 1-based like the API.
  Findings always refer to `originalCode`, so only put smell markers on an editor showing the original code.

## API layer (`api/`)

All HTTP goes through `http` in `api/http.ts` (adds `Authorization: Bearer`, JSON, error mapping). Pages call the
typed functions; each takes an optional trailing `signal`:

- `auth.ts`: `register(req)`, `login(req)`, `getCurrentUser()` — pages use `useAuth()` instead.
- `analyses.ts`: `createAnalysis(req)`, `listAnalyses({page,pageSize,search})`, `getAnalysis(id)`,
  `getSmells(id, {severity,ruleId,autoFixable})`, `deleteAnalysis(id, version)`,
  `previewRefactoring(id, {mode, smellIds, expectedVersion})`,
  `applyRefactoring(id, {mode, smellIds, expectedVersion, previewHash})`, `undoRefactoring(id, expectedVersion)`,
  `downloadAnalysis(id, 'original'|'refactored')` → `{ blob, fileName }` (save with `saveBlob` from `utils/download.ts`).
- `catalog.ts`: `getLanguages()`, `getSamples(languageId)`, `getRules(language)`.
- `dashboard.ts`: `getDashboard()`. `admin.ts`: `getAuditLogs({page,pageSize,action,userName})`.
- `types.ts` mirrors the C# DTOs (camelCase, enums as string unions, dates as ISO strings) and exports the enum
  value lists (`SEVERITIES`, `AUDIT_ACTIONS`, …) for filters.

Errors: every failure is an `ApiError { status, code, detail, title, traceId, errors, sessionEnded }`.
`status` is 0 and `code` is `generic.network` when the server cannot be reached. Helpers: `isApiError(e)`,
`isAbortError(e)`, `isStaleStateError(e)` (409 `concurrency.conflict` / `refactoring.stale_preview`), and the
`ErrorCodes` constants in `api/errorCodes.ts`. A 401 on a request that carried a token signs the user out and
shows a "session expired" toast automatically.

```tsx
const toast = useToast();
const apply = useAction((smellId: number) =>
  applyRefactoring(analysis.id, { mode: 'selected', smellIds: [smellId], expectedVersion: analysis.version, previewHash }));

async function handleApply(smellId: number) {
  try {
    const result = await apply.run(smellId);
    setData(result.analysis);
    if (result.changed) toast.success(t('analyzer:toast.applied'));
    else toast.info(t('common:toast.noChanges'));          // "No changes — already refactored"
  } catch (error) {
    toast.apiError(error);                                  // translated errors:<code>
    if (isStaleStateError(error)) reload();                 // 409 → reload the analysis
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
  and `auth`, `dashboard`, `analyzer`, `history`, `catalog`, `admin` (page authors — currently `{}`).
  All are registered in `i18n/index.ts`; `common` is the default namespace.
- In components: `const { t } = useTranslation();` then `t('actions.save')` (common) or `t('history:table.caption')`.
  **No user-visible literal strings in components** — including `aria-label`, `title`, `placeholder`.
- EN and TR must have identical files, keys and `{{placeholders}}`; `npm run lint` fails otherwise and prints the
  differences. Empty strings are rejected too.
- Technical terms (code smell, refactoring, diff) may stay English in Turkish text.
- Already in `common`: `app.*`, `nav.*`, `pages.*` (page titles), `actions.*` (apply, back, cancel, clear, close,
  confirm, copy, delete, dismiss, download, open, refresh, retry, save, search, signOut, undo, upload, view),
  `labels.*`, `states.*`, `pagination.*`, `toast.*` (`noChanges`, `conflictReloaded`, `stalePreviewReloaded`,
  `sessionExpired`, `copied`, `deleted`), `language.*`, `userMenu.*`, `editor.*`, `notFound.*`, `forbidden.*`.

Backend-driven texts are translated by key with a fallback to the backend's English text. Use
`useLabels()` from `i18n/useLabels.ts` — do not build these keys by hand:

| Helper | Key pattern | Fallback |
|---|---|---|
| `errorMessage(error)` | `errors:<code>` — nested by the dots: `errors.json → { "auth": { "invalid_credentials": … } }`; client-side codes live under `generic.*` | `error.detail` → `error.title` → `errors:generic.unknown` |
| `reason(code, fallback?)` | `reasons:<ReasonCode>` (`notFixableReason`, `failureReason`, `FixResultDto.reasonCode`) | `fallback` → the code |
| `ruleText(ruleId, field, fallback)` | `rules:<RuleId>.<name｜description｜rationale｜suggestion｜detection>` | the `RuleDto` / `CodeSmellDto` text you pass |
| `smellMessage(smell)` | `rules:<RuleId>.message` interpolated with `smell.messageArgs` | `smell.description` (also when an argument is missing) |
| `ruleSafetyCondition(ruleId, index, fallback)` | `rules:<RuleId>.safety.<index>` for `RuleDto.safetyConditions[index]` | the backend text |
| `ruleParameter(name)` | `rules:parameters.<name>` for keys of `RuleDto.parameters` | the name |
| `enumLabel(group, value)` | `enums:<group>.<value>`; groups: `severity`, `category`, `analysisStatus`, `sourceStatus`, `smellStatus`, `suggestionKind`, `refactoringStatus`, `validationStatus` (incl. `NotValidated`, `NotRun`, `Unavailable`), `fixStatus`, `diagnosticLevel`, `codeVersion` (`original`/`refactored`), `auditAction`, `role` | the raw value |

Formatting: `formatDateTime(iso)`, `formatDate(iso)`, `formatNumber(n)` from `utils/format.ts` use `Intl` with the
current interface language (call them during render of a component that uses `useTranslation`).

## Test ids

All `data-testid` values come from `src/app/testIds.ts` — never write the string inline. Convention: kebab-case,
prefixed by area (`analyzer-apply-all`); repeated items are functions (`testIds.history.row(id)` → `history-row-42`).
Ids for the expected controls of every page are already defined (`login`, `register`, `dashboard`, `analyzer`,
`preview`, `history`, `rules`, `adminLogs`); add missing ones to the section of your page. Shared components
have defaults (`toast-success|info|warning|error`, `confirm-dialog`, `confirm-accept`, `confirm-cancel`,
`error-state`, `error-retry`, `empty-state`, `spinner`, `pagination-*`, `code-editor`, `diff-viewer`); pass
`testId` to override when a page shows more than one.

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
