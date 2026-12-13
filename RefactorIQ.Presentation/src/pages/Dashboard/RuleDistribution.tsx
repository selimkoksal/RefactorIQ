import { useTranslation } from 'react-i18next';
import type { CountByKeyDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import { useLabels } from '../../i18n/useLabels';
import type { BarListItem } from './BarList';
import { DistributionCard } from './DistributionCard';

/** Most frequent rule first; equal counts by rule id, so the order never jumps between visits. */
function byCountThenRuleId(a: CountByKeyDto, b: CountByKeyDto): number {
  if (a.count !== b.count) {
    return b.count - a.count;
  }
  if (a.key === b.key) {
    return 0;
  }
  return a.key < b.key ? -1 : 1;
}

export interface RuleDistributionProps {
  distribution: ReadonlyArray<CountByKeyDto>;
}

/** Findings per rule, exactly the rules the API listed. */
export function RuleDistribution({ distribution }: RuleDistributionProps) {
  const { t } = useTranslation();
  const { ruleText } = useLabels();

  const items: BarListItem[] = [...distribution].sort(byCountThenRuleId).map((entry) => {
    // The dashboard only receives the rule id; an untranslated rule is shown by its id alone.
    const name = ruleText(entry.key, 'name', '');
    return {
      key: entry.key,
      label: name || entry.key,
      code: name ? entry.key : undefined,
      count: entry.count,
      testId: testIds.dashboard.ruleItem(entry.key),
    };
  });

  return (
    <DistributionCard
      title={t('dashboard:rules.title')}
      items={items}
      emptyText={t('dashboard:distribution.empty')}
      testId={testIds.dashboard.ruleDistribution}
      emptyTestId={testIds.dashboard.ruleEmpty}
    />
  );
}
