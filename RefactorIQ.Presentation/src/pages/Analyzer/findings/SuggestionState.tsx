import { useTranslation } from 'react-i18next';
import type { RefactoringSuggestionDto } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Badge } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import { formatDateTime } from '../../../utils/format';
import { suggestionTone, validationTone } from '../refactoring/tones';
import styles from './Findings.module.css';

export interface SuggestionStateProps {
  smellId: number;
  suggestion: RefactoringSuggestionDto;
}

/**
 * State of one refactoring suggestion exactly as the backend stored it: its kind, whether it is
 * pending / applied / rejected / advisory, the validation status of an automatic fix and, when
 * the engine refused or rolled the fix back, the reason.
 */
export function SuggestionState({ smellId, suggestion }: SuggestionStateProps) {
  const { t } = useTranslation();
  const { enumLabel, reason } = useLabels();
  const isAutomatic = suggestion.kind === 'Automatic';

  return (
    <div className={styles.suggestion}>
      <div className={styles.badges}>
        <span className={styles.kind}>{enumLabel('suggestionKind', suggestion.kind)}</span>
        <Badge tone={suggestionTone(suggestion.appliedStatus)} testId={testIds.analyzer.smellFixStatus(smellId)}>
          {enumLabel('refactoringStatus', suggestion.appliedStatus)}
        </Badge>
        {isAutomatic && (
          <Badge
            tone={validationTone(suggestion.validationStatus)}
            title={t('analyzer:finding.validationHint')}
            testId={testIds.analyzer.smellValidation(smellId)}
          >
            {t('analyzer:finding.validation', { status: enumLabel('validationStatus', suggestion.validationStatus) })}
          </Badge>
        )}
        {suggestion.appliedAtUtc !== null && (
          <span className={styles.appliedAt}>{formatDateTime(suggestion.appliedAtUtc)}</span>
        )}
      </div>
      {suggestion.failureReason !== null && (
        <p className={styles.reason} data-testid={testIds.analyzer.smellFailureReason(smellId)}>
          {reason(suggestion.failureReason)}
        </p>
      )}
    </div>
  );
}
