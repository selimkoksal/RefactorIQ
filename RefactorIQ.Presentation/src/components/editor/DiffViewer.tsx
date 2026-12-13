import { DiffEditor } from '@monaco-editor/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../app/testIds';
import { cx } from '../../utils/cx';
import { Spinner } from '../ui/Spinner/Spinner';
import styles from './Editor.module.css';
import type { EditorRange } from './markers';
import { EDITOR_FONT_FAMILY, MONACO_THEME, type monaco } from './monacoSetup';
import { clearReveal, revealRange } from './reveal';

export interface DiffViewerProps {
  /** Left side: the code before the change. */
  original: string;
  /** Right side: the code after the change. */
  modified: string;
  /** Monaco language id — use LanguageDto.editorLanguageId. Default: plaintext. */
  language?: string;
  /**
   * A place in the original (left) code to scroll to, select and mark — findings always refer to
   * the original code. Pass a new object to reveal it again; null or undefined removes the mark.
   */
  revealOriginalRange?: EditorRange | null;
  /** Two columns (true) or a single inline column (false). Default: true. */
  sideBySide?: boolean;
  /** CSS height. Default: '100%' (the parent must then have a height). */
  height?: string | number;
  /** Draws a border and rounded corners. Default: true. */
  bordered?: boolean;
  /** Accessible name. Default: "Code changes: original on the left, refactored on the right". */
  ariaLabel?: string;
  testId?: string;
}

/** Read-only before/after comparison using Monaco's diff editor. */
export function DiffViewer({
  original,
  modified,
  language = 'plaintext',
  revealOriginalRange,
  sideBySide = true,
  height = '100%',
  bordered = true,
  ariaLabel,
  testId = testIds.ui.diffViewer,
}: DiffViewerProps) {
  const { t } = useTranslation();
  const [editor, setEditor] = useState<monaco.editor.IStandaloneDiffEditor | null>(null);
  const models = useRef<monaco.editor.IDiffEditorModel | null>(null);
  const label = ariaLabel ?? t('editor.diffLabel');

  const options = useMemo<monaco.editor.IDiffEditorConstructionOptions>(
    () => ({
      automaticLayout: true,
      readOnly: true,
      originalEditable: false,
      renderSideBySide: sideBySide,
      // Keep the chosen layout even when the pane is narrow.
      useInlineViewWhenSpaceIsLimited: false,
      fontFamily: EDITOR_FONT_FAMILY,
      fontSize: 13,
      lineHeight: 20,
      fontLigatures: false,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      renderOverviewRuler: false,
      fixedOverflowWidgets: true,
      stickyScroll: { enabled: false },
      unicodeHighlight: { ambiguousCharacters: false },
      ariaLabel: label,
    }),
    [sideBySide, label],
  );

  // The library would dispose the two text models before the diff editor that still shows them,
  // which makes Monaco report an error. So we keep the models (keepCurrent*Model) and dispose
  // them ourselves one tick after unmount, when the editor is already gone.
  useEffect(
    () => () => {
      const current = models.current;
      models.current = null;
      if (current) {
        window.setTimeout(() => {
          current.original.dispose();
          current.modified.dispose();
        }, 0);
      }
    },
    [],
  );

  useEffect(() => {
    if (editor === null) {
      return;
    }
    if (revealOriginalRange) {
      revealRange(editor.getOriginalEditor(), revealOriginalRange);
    } else {
      clearReveal(editor.getOriginalEditor());
    }
  }, [editor, revealOriginalRange]);

  return (
    <div className={cx(styles.frame, bordered && styles.bordered)} style={{ height }} data-testid={testId}>
      <DiffEditor
        original={original}
        modified={modified}
        language={language}
        theme={MONACO_THEME}
        options={options}
        loading={<Spinner label={t('editor.loading')} />}
        keepCurrentOriginalModel
        keepCurrentModifiedModel
        onMount={(mounted) => {
          models.current = mounted.getModel();
          setEditor(mounted);
        }}
      />
    </div>
  );
}
