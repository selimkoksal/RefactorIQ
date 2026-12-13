import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../components/ui';
import type { OperationOutcome } from './operationOutcome';

/** Returns a function that announces the result of an apply or undo as a toast. */
export function useOutcomeToast(): (outcome: OperationOutcome) => void {
  const { t } = useTranslation();
  const toast = useToast();

  return useCallback(
    (outcome: OperationOutcome) => {
      if (outcome.kind === 'undo') {
        toast.success(t('analyzer:toast.undone'));
      } else if (outcome.changed) {
        toast.success(
          t('analyzer:toast.applied', { applied: outcome.appliedCount, rejected: outcome.rejectedCount }),
        );
      } else if (outcome.rejectedCount > 0) {
        toast.warning(t('analyzer:toast.nothingApplied', { rejected: outcome.rejectedCount }));
      } else {
        toast.info(t('toast.noChanges'));
      }
    },
    [t, toast],
  );
}
