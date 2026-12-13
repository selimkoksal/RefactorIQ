import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';

/*
 * Offline rule: Monaco is bundled from the npm package. By default @monaco-editor/react downloads
 * Monaco from a CDN — loader.config({ monaco }) below hands it our bundled copy instead, and the
 * web worker is built by Vite (the `?worker` import) and served from our own origin.
 *
 * Import this module (never 'monaco-editor' directly) wherever the Monaco API is needed.
 */

export const MONACO_THEME = 'refactoriq-dark';

/** Owner name of the markers set by CodeEditor (lets Monaco replace exactly our markers). */
export const MARKER_OWNER = 'refactoriq';

export const EDITOR_FONT_FAMILY = "'JetBrains Mono', ui-monospace, 'Cascadia Code', Consolas, monospace";

// Syntax highlighting comes from Monaco's built-in tokenizers, which need no language worker.
// The app never opens a language service (TypeScript, JSON, ...), so the base editor worker is
// the only one that is ever started.
self.MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};

// Mirrors styles/tokens.css — Monaco themes need literal hex values.
const palette = {
  surface1: '#11151c',
  surface2: '#171c25',
  surface3: '#1e2530',
  border: '#262e3b',
  borderStrong: '#364152',
  text: '#e4e8ee',
  textMuted: '#a3adbb',
  textSubtle: '#7d8998',
  lineNumber: '#566170',
  accent: '#6aa5f8',
  success: '#4cc38a',
  warning: '#e2b23e',
  danger: '#ef6b73',
  info: '#6fb3d6',
};

function withAlpha(hex: string, alphaHex: string): string {
  return `${hex}${alphaHex}`;
}

monaco.editor.defineTheme(MONACO_THEME, {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: '', foreground: 'e4e8ee' },
    { token: 'comment', foreground: '6f7c8c', fontStyle: 'italic' },
    { token: 'keyword', foreground: '7aa9f7' },
    { token: 'string', foreground: 'a8cc8c' },
    { token: 'string.escape', foreground: 'd9b877' },
    { token: 'number', foreground: 'e0a56b' },
    { token: 'type', foreground: '6cc5bd' },
    { token: 'namespace', foreground: '6cc5bd' },
    { token: 'delimiter', foreground: 'a3adbb' },
    { token: 'operator', foreground: 'a3adbb' },
  ],
  colors: {
    'editor.background': palette.surface1,
    'editor.foreground': palette.text,
    'editorGutter.background': palette.surface1,
    'editorLineNumber.foreground': palette.lineNumber,
    'editorLineNumber.activeForeground': palette.textMuted,
    'editor.lineHighlightBackground': palette.surface2,
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': withAlpha(palette.accent, '40'),
    'editor.inactiveSelectionBackground': withAlpha(palette.accent, '26'),
    'editor.selectionHighlightBackground': withAlpha(palette.accent, '1f'),
    'editor.wordHighlightBackground': withAlpha(palette.accent, '1f'),
    'editor.findMatchBackground': withAlpha(palette.warning, '59'),
    'editor.findMatchHighlightBackground': withAlpha(palette.warning, '2e'),
    'editorCursor.foreground': palette.accent,
    'editorWhitespace.foreground': palette.borderStrong,
    'editorIndentGuide.background1': palette.surface3,
    'editorIndentGuide.activeBackground1': palette.borderStrong,
    'editorBracketMatch.background': withAlpha(palette.accent, '26'),
    'editorBracketMatch.border': withAlpha(palette.accent, '80'),
    // One calm colour for every bracket level instead of Monaco's rainbow brackets.
    'editorBracketHighlight.foreground1': palette.text,
    'editorBracketHighlight.foreground2': palette.text,
    'editorBracketHighlight.foreground3': palette.text,
    'editorBracketHighlight.foreground4': palette.text,
    'editorBracketHighlight.foreground5': palette.text,
    'editorBracketHighlight.foreground6': palette.text,
    'editorBracketHighlight.unexpectedBracket.foreground': palette.danger,
    'editorError.foreground': palette.danger,
    'editorWarning.foreground': palette.warning,
    'editorInfo.foreground': palette.info,
    'editorHint.foreground': palette.textSubtle,
    'editorWidget.background': palette.surface2,
    'editorWidget.border': palette.borderStrong,
    'editorHoverWidget.background': palette.surface2,
    'editorHoverWidget.border': palette.borderStrong,
    'editorOverviewRuler.border': '#00000000',
    'input.background': palette.surface1,
    'input.border': palette.borderStrong,
    focusBorder: palette.accent,
    'scrollbar.shadow': '#00000000',
    'scrollbarSlider.background': withAlpha(palette.borderStrong, '80'),
    'scrollbarSlider.hoverBackground': withAlpha(palette.textSubtle, '80'),
    'scrollbarSlider.activeBackground': withAlpha(palette.textSubtle, 'b3'),
    'diffEditor.insertedTextBackground': withAlpha(palette.success, '38'),
    'diffEditor.removedTextBackground': withAlpha(palette.danger, '38'),
    'diffEditor.insertedLineBackground': withAlpha(palette.success, '1a'),
    'diffEditor.removedLineBackground': withAlpha(palette.danger, '1a'),
    'diffEditorGutter.insertedLineBackground': withAlpha(palette.success, '26'),
    'diffEditorGutter.removedLineBackground': withAlpha(palette.danger, '26'),
    'diffEditor.diagonalFill': palette.border,
    'diffEditor.border': palette.border,
  },
});

loader.config({ monaco });

// Monaco measures character widths once. If that happens before the bundled web font has
// loaded, the cursor drifts — so measure again as soon as the font is ready.
void document.fonts
  .load(`13px ${EDITOR_FONT_FAMILY}`)
  .then(() => monaco.editor.remeasureFonts())
  .catch(() => {
    // The fallback monospace font is used; nothing to re-measure.
  });

export { monaco };
