import { Columns2, GitCompareArrows } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../../app/testIds';
import { CodeEditor } from '../../../components/editor/CodeEditor';
import { DiffViewer } from '../../../components/editor/DiffViewer';
import type { EditorMarker, EditorRange } from '../../../components/editor/markers';
import { cx } from '../../../utils/cx';
import styles from './EditorPanes.module.css';

type View = 'split' | 'diff';

export interface EditorPanesProps {
  /** Monaco language id (LanguageDto.editorLanguageId). */
  editorLanguage: string;
  /** The draft, or the original code of the saved analysis. */
  source: string;
  /** Refactored code of the saved analysis; null until a fix has been applied (and for a draft). */
  refactored: string | null;
  /** True while a saved analysis is on screen (changes the pane title). */
  isAnalysis: boolean;
  /** Findings and diagnostics of the source. They always refer to the original code. */
  markers: ReadonlyArray<EditorMarker>;
  /** The place to show in the original code; a new object reveals it again. Null removes the mark. */
  target: EditorRange | null;
  /** Called when the user edits the source (only possible while there is no refactored code). */
  onSourceChange: (code: string) => void;
}

/**
 * The code area. A draft or an analysis without applied fixes shows one editable editor.
 * Once refactored code exists, original and refactored are shown read-only side by side,
 * or as a diff.
 */
export function EditorPanes({
  editorLanguage,
  source,
  refactored,
  isAnalysis,
  markers,
  target,
  onSourceChange,
}: EditorPanesProps) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>('split');
  const sourceTitleId = useId();
  const refactoredTitleId = useId();
  const hasRefactored = refactored !== null;
  const showDiff = hasRefactored && view === 'diff';

  return (
    <div className={styles.root}>
      {hasRefactored && (
        <div className={styles.viewBar} role="group" aria-label={t('analyzer:editor.viewLabel')}>
          <button
            type="button"
            className={cx(styles.viewButton, view === 'split' && styles.viewActive)}
            aria-pressed={view === 'split'}
            onClick={() => setView('split')}
            data-testid={testIds.analyzer.viewSplit}
          >
            <Columns2 aria-hidden="true" />
            {t('analyzer:editor.viewSplit')}
          </button>
          <button
            type="button"
            className={cx(styles.viewButton, view === 'diff' && styles.viewActive)}
            aria-pressed={view === 'diff'}
            onClick={() => setView('diff')}
            data-testid={testIds.analyzer.viewDiff}
          >
            <GitCompareArrows aria-hidden="true" />
            {t('analyzer:editor.viewDiff')}
          </button>
        </div>
      )}

      {showDiff ? (
        <section key="diff" className={styles.pane} aria-label={t('analyzer:editor.diff')}>
          <header className={styles.paneHeader}>
            <h2 className={styles.paneTitle}>{t('analyzer:editor.original')}</h2>
            <h2 className={styles.paneTitle}>{t('analyzer:editor.refactored')}</h2>
          </header>
          <div className={styles.editor}>
            <DiffViewer
              original={source}
              modified={refactored}
              language={editorLanguage}
              revealOriginalRange={target}
              bordered={false}
              testId={testIds.analyzer.diff}
            />
          </div>
        </section>
      ) : (
        <div className={cx(styles.panes, hasRefactored && styles.two)}>
          <section key="source" className={styles.pane} aria-labelledby={sourceTitleId}>
            <header className={styles.paneHeader}>
              <h2 id={sourceTitleId} className={styles.paneTitle}>
                {isAnalysis ? t('analyzer:editor.original') : t('analyzer:editor.source')}
              </h2>
              <span className={styles.paneHint}>
                {hasRefactored ? t('analyzer:editor.readOnly') : isAnalysis ? t('analyzer:editor.editHint') : ''}
              </span>
            </header>
            <div className={styles.editor}>
              <CodeEditor
                value={source}
                onChange={hasRefactored ? undefined : onSourceChange}
                language={editorLanguage}
                readOnly={hasRefactored}
                markers={markers}
                revealRange={target}
                bordered={false}
                ariaLabel={isAnalysis ? t('analyzer:editor.originalLabel') : undefined}
                testId={testIds.analyzer.editor}
              />
            </div>
          </section>

          {hasRefactored && (
            <section key="refactored" className={styles.pane} aria-labelledby={refactoredTitleId}>
              <header className={styles.paneHeader}>
                <h2 id={refactoredTitleId} className={styles.paneTitle}>
                  {t('analyzer:editor.refactored')}
                </h2>
                <span className={styles.paneHint}>{t('analyzer:editor.readOnly')}</span>
              </header>
              <div className={styles.editor}>
                <CodeEditor
                  value={refactored}
                  language={editorLanguage}
                  readOnly
                  bordered={false}
                  ariaLabel={t('analyzer:editor.refactoredLabel')}
                  testId={testIds.analyzer.refactoredEditor}
                />
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
