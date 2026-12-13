import { useTranslation } from 'react-i18next';
import { testIds } from '../../app/testIds';
import { cx } from '../../utils/cx';
import { formatNumber } from '../../utils/format';
import styles from './RuleCatalog.module.css';
import { RULE_FILTER_LABEL_KEYS, RULE_FILTERS, type RuleFilterValue } from './fixTypeFilter';

interface RuleFilterProps {
  value: RuleFilterValue;
  onChange: (value: RuleFilterValue) => void;
  /** Number of rules behind each choice; omitted while the rules are still loading. */
  counts?: Record<RuleFilterValue, number>;
}

/** "All / Automatic fix / Suggestion only" toggle of the rule catalog. */
export function RuleFilter({ value, onChange, counts }: RuleFilterProps) {
  const { t } = useTranslation();

  return (
    <div className={styles.filterField}>
      <span className={styles.filterLabel} aria-hidden="true">
        {t('catalog:filter.label')}
      </span>
      <div className={styles.filter} role="group" aria-label={t('catalog:filter.label')} data-testid={testIds.ruleCatalog.filter}>
        {RULE_FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            className={cx(styles.filterOption, option === value && styles.filterSelected)}
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            data-testid={testIds.ruleCatalog.filterOption(option)}
          >
            {t(RULE_FILTER_LABEL_KEYS[option])}
            {counts && <span className={styles.filterCount}>{formatNumber(counts[option])}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
