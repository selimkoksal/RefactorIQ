import type { RuleDto } from '../../api/types';

/** The fix-type filter of the rule catalog. The values are also used in data-testid and must stay stable. */
export const RULE_FILTERS = ['all', 'auto-fix', 'suggestion'] as const;
export type RuleFilterValue = (typeof RULE_FILTERS)[number];

/** Translation key of each filter choice. */
export const RULE_FILTER_LABEL_KEYS: Record<RuleFilterValue, string> = {
  all: 'catalog:filter.all',
  'auto-fix': 'catalog:fixType.automatic',
  suggestion: 'catalog:fixType.suggestionOnly',
};

export function matchesRuleFilter(rule: RuleDto, filter: RuleFilterValue): boolean {
  if (filter === 'all') {
    return true;
  }
  return filter === 'auto-fix' ? rule.supportsAutoFix : !rule.supportsAutoFix;
}

/** How many rules each filter choice would show. */
export function countByRuleFilter(rules: readonly RuleDto[]): Record<RuleFilterValue, number> {
  const automatic = rules.filter((rule) => rule.supportsAutoFix).length;
  return { all: rules.length, 'auto-fix': automatic, suggestion: rules.length - automatic };
}
