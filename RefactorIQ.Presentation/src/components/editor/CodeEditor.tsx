import { Editor } from '@monaco-editor/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../app/testIds';
import { cx } from '../../utils/cx';
import { Spinner } from '../ui/Spinner/Spinner';
import styles from './Editor.module.css';
import type { EditorMarker } from './markers';
import { EDITOR_FONT_FAMILY, MARKER_OWNER, MONACO_THEME, monaco } from './monacoSetup';

type StandaloneEditor = monaco.editor.IStandaloneCodeEditor;

export interface CodeEditorProps {
  value: string;
  /** Called with the new text on every edit. Omit for a read-only viewer. */
  onChange?: (value: string) => void;
  /** Monaco language id — use LanguageDto.editorLanguageId (e.g. "csharp"). Default: plaintext. */
  language?: string;
  readOnly?: boolean;
  /** Squiggles for findings and diagnostics. Memoise the array (useMemo) to avoid needless updates. */
  markers?: ReadonlyArray<EditorMarker>;
  /** 1-based line to scroll to and highlight, e.g. the start line of the selected finding. */
  revealLine?: number;
  /** Change this value to reveal the same line again (e.g. a click counter). */
  revealKey?: string | number;
  /** CSS height of the editor. Default: '100%' (the parent must then have a height). */
  height?: string | number;
  /** Draws a border and rounded corners. Set to false inside a Card with padded={false}. Default: true. */
  bordered?: boolean;
  /** Accessible name of the editor. Default: "Source code". */
  ariaLabel?: string;
  testId?: string;
}

const BASE_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  automaticLayout: true,
  fontFamily: EDITOR_FONT_FAMILY,
  fontSize: 13,
  lineHeight: 20,
  fontLigatures: false,
  tabSize: 4,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  renderLineHighlight: 'line',
  padding: { top: 8, bottom: 8 },
  fixedOverflowWidgets: true,
  stickyScroll: { enabled: false },
  // No language service runs in the browser, so word-based completion would only be noise.
  quickSuggestions: false,
  suggestOnTriggerCharacters: false,
  wordBasedSuggestions: 'off',
  // Turkish letters such as "ı" must not be flagged as look-alike characters.
  unicodeHighlight: { ambiguousCharacters: false },
};

const SEVERITIES: Record<EditorMarker['severity'], monaco.MarkerSeverity> = {
  error: monaco.MarkerSeverity.Error,
  warning: monaco.MarkerSeverity.Warning,
  info: monaco.MarkerSeverity.Info,
  hint: monaco.MarkerSeverity.Hint,
};

function toMonacoMarker(marker: EditorMarker): monaco.editor.IMarkerData {
  return {
    startLineNumber: marker.startLine,
    startColumn: marker.startColumn,
    endLineNumber: marker.endLine,
    endColumn: marker.endColumn,
    message: marker.message,
    severity: SEVERITIES[marker.severity],
    code: marker.code,
    source: 'RefactorIQ',
  };
}

/** Monaco code editor with the RefactorIQ theme, finding markers and "go to line". */
export function CodeEditor({
  value,
  onChange,
  language = 'plaintext',
  readOnly = false,
  markers,
  revealLine,
  revealKey,
  height = '100%',
  bordered = true,
  ariaLabel,
  testId = testIds.ui.codeEditor,
}: CodeEditorProps) {
  const { t } = useTranslation();
  const [editor, setEditor] = useState<StandaloneEditor | null>(null);
  const highlight = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const label = ariaLabel ?? t('editor.codeLabel');

  const options = useMemo(() => ({ ...BASE_OPTIONS, readOnly, ariaLabel: label }), [readOnly, label]);

  useEffect(() => {
    const model = editor?.getModel();
    if (model) {
      monaco.editor.setModelMarkers(model, MARKER_OWNER, (markers ?? []).map(toMonacoMarker));
    }
  }, [editor, markers]);

  useEffect(() => {
    const model = editor?.getModel();
    if (!editor || !model || revealLine === undefined) {
      return;
    }
    const line = Math.min(Math.max(1, Math.trunc(revealLine)), model.getLineCount());
    editor.revealLineInCenterIfOutsideViewport(line);
    editor.setPosition({ lineNumber: line, column: 1 });
    highlight.current?.clear();
    highlight.current = editor.createDecorationsCollection([
      {
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          className: 'riq-line-highlight',
          linesDecorationsClassName: 'riq-line-highlight-gutter',
        },
      },
    ]);
  }, [editor, revealLine, revealKey]);

  return (
    <div className={cx(styles.frame, bordered && styles.bordered)} style={{ height }} data-testid={testId}>
      <Editor
        value={value}
        language={language}
        theme={MONACO_THEME}
        options={options}
        loading={<Spinner label={t('editor.loading')} />}
        onChange={(next) => onChange?.(next ?? '')}
        onMount={setEditor}
      />
    </div>
  );
}
