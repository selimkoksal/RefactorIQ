import { Download, Eye, Trash2, Undo2, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnalysisDetailDto, CodeVersion } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Button, ConfirmDialog, LinkButton } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import { ALL_FIXES, previewLocation } from '../refactoring/fixSelection';
import type { BusyAction } from '../useAnalysisActions';
import styles from './Actions.module.css';

export interface ActionsBarProps {
  analysis: AnalysisDetailDto;
  busy: BusyAction | null;
  onApplyAll: () => void;
  onUndo: () => void;
  onDownload: (version: CodeVersion) => void;
  /** Resolves when the delete request has finished (successfully or not). */
  onDelete: () => Promise<void>;
}

/** Operations on the whole analysis: preview / apply all safe fixes, undo, download, delete. */
export function ActionsBar({ analysis, busy, onApplyAll, onUndo, onDownload, onDelete }: ActionsBarProps) {
  const { t } = useTranslation();
  const { reason } = useLabels();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isBusy = busy !== null;

  // Why "all safe fixes" is not offered — taken from what the backend reported about this analysis.
  let fixesUnavailable: string | undefined;
  if (analysis.status === 'InvalidSource') {
    fixesUnavailable = reason('SourceHasSyntaxErrors');
  } else if (analysis.sourceStatus === 'CompilationErrors') {
    fixesUnavailable = reason('SourceHasCompilationErrors');
  } else if (!analysis.smells.some((smell) => smell.isAutoFixable)) {
    fixesUnavailable = t('analyzer:actions.noAutoFixes');
  }
  const fixesOffered = fixesUnavailable === undefined;

  async function confirmDelete(): Promise<void> {
    await onDelete();
    setConfirmingDelete(false);
  }

  return (
    <div className={styles.bar} role="group" aria-label={t('analyzer:actions.label')} data-testid={testIds.analyzer.actions}>
      <div className={styles.group}>
        {fixesOffered ? (
          <LinkButton
            to={previewLocation(analysis.id, ALL_FIXES)}
            icon={<Eye />}
            testId={testIds.analyzer.previewButton}
          >
            {t('analyzer:actions.previewAll')}
          </LinkButton>
        ) : (
          <Button icon={<Eye />} disabled title={fixesUnavailable} testId={testIds.analyzer.previewButton}>
            {t('analyzer:actions.previewAll')}
          </Button>
        )}
        <Button
          variant="primary"
          icon={<Wand2 />}
          loading={busy?.kind === 'applyAll'}
          disabled={!fixesOffered || isBusy}
          title={fixesUnavailable}
          onClick={onApplyAll}
          testId={testIds.analyzer.applyAllButton}
        >
          {t('analyzer:actions.applyAll')}
        </Button>
        <Button
          icon={<Undo2 />}
          loading={busy?.kind === 'undo'}
          disabled={!analysis.canUndo || isBusy}
          title={analysis.canUndo ? t('analyzer:actions.undoHint') : t('analyzer:actions.nothingToUndo')}
          onClick={onUndo}
          testId={testIds.analyzer.undoButton}
        >
          {t('actions.undo')}
        </Button>
      </div>

      <div className={styles.group}>
        <Button
          variant="ghost"
          icon={<Download />}
          loading={busy?.kind === 'download' && busy.version === 'original'}
          disabled={isBusy}
          onClick={() => onDownload('original')}
          testId={testIds.analyzer.downloadOriginal}
        >
          {t('analyzer:actions.downloadOriginal')}
        </Button>
        <Button
          variant="ghost"
          icon={<Download />}
          loading={busy?.kind === 'download' && busy.version === 'refactored'}
          disabled={analysis.refactoredCode === null || isBusy}
          title={analysis.refactoredCode === null ? t('analyzer:actions.noRefactoredCode') : undefined}
          onClick={() => onDownload('refactored')}
          testId={testIds.analyzer.downloadRefactored}
        >
          {t('analyzer:actions.downloadRefactored')}
        </Button>
        <Button
          variant="ghost"
          icon={<Trash2 />}
          disabled={isBusy}
          onClick={() => setConfirmingDelete(true)}
          testId={testIds.analyzer.deleteButton}
        >
          {t('analyzer:actions.delete')}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title={t('analyzer:delete.title')}
        message={t('analyzer:delete.message', { fileName: analysis.fileName })}
        confirmLabel={t('analyzer:actions.delete')}
        tone="danger"
        busy={busy?.kind === 'delete'}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmingDelete(false)}
      />
    </div>
  );
}
