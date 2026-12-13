import { useTranslation } from 'react-i18next';
import { SEVERITIES, type Severity } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Select, type SelectOption } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import type { FindingFilters, FindingSort, FixFilter } from '../analyzerModel';
import styles from './Findings.module.css';

export interface FindingFilterBarProps {
  filters: FindingFilters;
  /** Rule ids that occur in the analysis, for the rule filter. */
  ruleIds: ReadonlyArray<string>;
  onChange: (filters: FindingFilters) => void;
}

/** Severity, rule and fix-type filters plus the sort order of the findings list. */
export function FindingFilterBar({ filters, ruleIds, onChange }: FindingFilterBarProps) {
  const { t } = useTranslation();
  const { enumLabel, ruleText } = useLabels();

  const severityOptions: SelectOption<Severity | ''>[] = [
    { value: '', label: t('analyzer:filters.allSeverities') },
    // Most serious first.
    ...[...SEVERITIES].reverse().map((severity) => ({ value: severity, label: enumLabel('severity', severity) })),
  ];
  const ruleOptions: SelectOption[] = [
    { value: '', label: t('analyzer:filters.allRules') },
    ...ruleIds.map((ruleId) => {
      const name = ruleText(ruleId, 'name', '');
      return { value: ruleId, label: name ? `${ruleId} · ${name}` : ruleId };
    }),
  ];
  const fixOptions: SelectOption<FixFilter | ''>[] = [
    { value: '', label: t('analyzer:filters.allFixTypes') },
    { value: 'auto', label: t('analyzer:filters.autoFixable') },
    { value: 'manual', label: t('analyzer:filters.manualOnly') },
  ];
  const sortOptions: SelectOption<FindingSort>[] = [
    { value: 'position', label: t('analyzer:filters.sortPosition') },
    { value: 'severity', label: t('analyzer:filters.sortSeverity') },
    { value: 'rule', label: t('analyzer:filters.sortRule') },
  ];

  return (
    <div className={styles.filters} role="group" aria-label={t('analyzer:filters.label')}>
      <Select
        label={t('analyzer:filters.severity')}
        hideLabel
        value={filters.severity}
        options={severityOptions}
        onChange={(severity) => onChange({ ...filters, severity })}
        testId={testIds.analyzer.filterSeverity}
      />
      <Select
        label={t('analyzer:filters.rule')}
        hideLabel
        value={filters.ruleId}
        options={ruleOptions}
        onChange={(ruleId) => onChange({ ...filters, ruleId })}
        testId={testIds.analyzer.filterRule}
      />
      <Select
        label={t('analyzer:filters.fixType')}
        hideLabel
        value={filters.fix}
        options={fixOptions}
        onChange={(fix) => onChange({ ...filters, fix })}
        testId={testIds.analyzer.filterAutoFixable}
      />
      <Select
        label={t('analyzer:filters.sort')}
        hideLabel
        value={filters.sort}
        options={sortOptions}
        onChange={(sort) => onChange({ ...filters, sort })}
        testId={testIds.analyzer.sortSelect}
      />
    </div>
  );
}
