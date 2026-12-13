import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../../app/testIds';
import { Badge } from '../../../components/ui';
import { FixList } from '../refactoring/FixList';
import type { OperationOutcome } from '../refactoring/operationOutcome';
import { ValidationStages } from '../refactoring/ValidationStages';
import styles from './Actions.module.css';

export interface OperationResultProps {
  outcome: OperationOutcome;
  onDismiss: () => void;
}

/**
 * Compact report of the last apply or undo: the counts and validation stages the server
 * returned, and every rejected fix with its reason.
 */
export function OperationResult({ outcome, onDismiss }: OperationResultProps) {
  const { t } = useTranslation();
  const rejected = outcome.fixes.filter((fix) => fix.status === 'Rejected');

  return (
    <section className={styles.result} aria-label={t('analyzer:result.label')} data-testid={testIds.analyzer.result}>
      <div className={styles.resultHead}>
        <div className={styles.resultInfo}>
          <h2 className={styles.resultTitle}>
            {outcome.kind === 'undo' ? t('analyzer:result.undoTitle') : t('analyzer:result.applyTitle')}
          </h2>
          {outcome.kind === 'apply' && (
            <>
              <Badge tone={outcome.appliedCount > 0 ? 'success' : 'neutral'} testId={testIds.analyzer.resultApplied}>
                {t('analyzer:result.applied', { applied: outcome.appliedCount })}
              </Badge>
              <Badge tone={outcome.rejectedCount > 0 ? 'danger' : 'neutral'} testId={testIds.analyzer.resultRejected}>
                {t('analyzer:result.rejected', { rejected: outcome.rejectedCount })}
              </Badge>
              <span className={styles.resultMeta}>
                {t('analyzer:result.passes', { passes: outcome.passes })}
                {' · '}
                {outcome.reachedFixedPoint
                  ? t('analyzer:result.fixedPointReached')
                  : t('analyzer:result.fixedPointNotReached')}
              </span>
            </>
          )}
          <div className={styles.resultStages}>
            <ValidationStages
              report={outcome.validation}
              testIds={{
                root: testIds.analyzer.resultValidation,
                syntax: testIds.analyzer.resultSyntax,
                compilation: testIds.analyzer.resultCompilation,
                semantic: testIds.analyzer.resultSemantic,
              }}
            />
          </div>
        </div>
        <button
          type="button"
          className={styles.dismiss}
          aria-label={t('actions.dismiss')}
          onClick={onDismiss}
          data-testid={testIds.analyzer.resultDismiss}
        >
          <X aria-hidden="true" />
        </button>
      </div>

      {rejected.length > 0 && (
        <div className={styles.resultBody}>
          <h3 className={styles.resultSubtitle}>{t('analyzer:result.rejectedTitle')}</h3>
          <div className={styles.resultList}>
            <FixList
              fixes={rejected}
              label={t('analyzer:result.rejectedTitle')}
              testId={testIds.analyzer.resultRejectedList}
              itemTestId={testIds.analyzer.resultRejectedItem}
            />
          </div>
        </div>
      )}
    </section>
  );
}
