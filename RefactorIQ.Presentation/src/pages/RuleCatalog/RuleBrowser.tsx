import { ListFilter } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getRules } from '../../api/catalog';
import type { LanguageDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import { Button, Card, EmptyState, ErrorState, Select, Spinner } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { RuleCard } from './RuleCard';
import styles from './RuleCatalog.module.css';
import { RuleFilter } from './RuleFilter';
import { countByRuleFilter, matchesRuleFilter, type RuleFilterValue } from './fixTypeFilter';

interface RuleBrowserProps {
  /** Languages reported by GET /api/languages (at least one). */
  languages: readonly LanguageDto[];
  initialLanguageId: string;
}

/** Language and fix-type choices plus the rules of the chosen language (GET /api/rules?language=). */
export function RuleBrowser({ languages, initialLanguageId }: RuleBrowserProps) {
  const { t } = useTranslation();
  const [languageId, setLanguageId] = useState(initialLanguageId);
  const [filter, setFilter] = useState<RuleFilterValue>('all');

  const load = useCallback((signal: AbortSignal) => getRules(languageId, signal), [languageId]);
  const { data: rules, error, reload } = useAsync(load);

  const visibleRules = rules?.filter((rule) => matchesRuleFilter(rule, filter));

  function renderRules() {
    if (error) {
      return (
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      );
    }
    if (!rules || !visibleRules) {
      return <Spinner block />;
    }
    if (rules.length === 0) {
      return (
        <Card>
          <EmptyState
            title={t('catalog:empty.title')}
            description={t('catalog:empty.description')}
            testId={testIds.ruleCatalog.empty}
          />
        </Card>
      );
    }
    if (visibleRules.length === 0) {
      return (
        <Card>
          <EmptyState
            icon={<ListFilter aria-hidden="true" />}
            title={t('catalog:empty.filteredTitle')}
            description={t('states.noResults')}
            action={<Button onClick={() => setFilter('all')}>{t('catalog:empty.showAll')}</Button>}
            testId={testIds.ruleCatalog.empty}
          />
        </Card>
      );
    }
    return (
      <ul className={styles.list} data-testid={testIds.rules.list}>
        {visibleRules.map((rule) => (
          <li key={rule.id}>
            <RuleCard rule={rule} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <div className={styles.toolbar}>
        <Select
          className={styles.languageSelect}
          label={t('catalog:language.label')}
          value={languageId}
          options={languages.map((language) => ({ value: language.id, label: language.displayName }))}
          onChange={setLanguageId}
          testId={testIds.rules.languageSelect}
        />
        <RuleFilter value={filter} onChange={setFilter} counts={rules ? countByRuleFilter(rules) : undefined} />
      </div>
      {renderRules()}
    </>
  );
}
