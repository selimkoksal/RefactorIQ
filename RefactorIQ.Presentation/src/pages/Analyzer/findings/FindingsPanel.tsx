import { CircleCheck } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodeSmellDto, RuleDto } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Button, EmptyState } from '../../../components/ui';
import { DEFAULT_FILTERS, ruleIdsOf, selectFindings, type FindingFilters } from '../analyzerModel';
import { FindingCard } from './FindingCard';
import { FindingFilterBar } from './FindingFilterBar';
import styles from './Findings.module.css';

export interface FindingsPanelProps {
  smells: ReadonlyArray<CodeSmellDto>;
  /** Rule catalogue by id: fallback texts for rules without a translation. */
  rules: ReadonlyMap<string, RuleDto>;
  /** The finding that is currently shown in the editor. */
  selectedId: number | null;
  /** Id of the finding whose fix is being applied right now. */
  applyingId: number | null;
  /** True while any server operation runs. */
  busy: boolean;
  onLocate: (smell: CodeSmellDto) => void;
  onPreview: (smell: CodeSmellDto) => void;
  onApply: (smell: CodeSmellDto) => void;
}

/** The findings of the analysis: filters, sort order and one card per finding. */
export function FindingsPanel({
  smells,
  rules,
  selectedId,
  applyingId,
  busy,
  onLocate,
  onPreview,
  onApply,
}: FindingsPanelProps) {
  const { t } = useTranslation();
  const [filters, setFilters] = useState<FindingFilters>(DEFAULT_FILTERS);
  const visible = useMemo(() => selectFindings(smells, filters), [smells, filters]);
  const ruleIds = useMemo(() => ruleIdsOf(smells), [smells]);
  const titleId = useId();

  return (
    <section className={styles.panel} aria-labelledby={titleId} data-testid={testIds.analyzer.findingsPanel}>
      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {t('analyzer:findings.title')}
        </h2>
        {smells.length > 0 && (
          <span className={styles.count} data-testid={testIds.analyzer.findingsCount}>
            {t('analyzer:findings.shown', { shown: visible.length, total: smells.length })}
          </span>
        )}
      </header>

      {smells.length === 0 ? (
        <EmptyState
          icon={<CircleCheck aria-hidden="true" />}
          title={t('analyzer:findings.noneTitle')}
          description={t('analyzer:findings.noneText')}
          testId={testIds.analyzer.noSmells}
        />
      ) : (
        <>
          <FindingFilterBar filters={filters} ruleIds={ruleIds} onChange={setFilters} />
          {visible.length === 0 ? (
            <EmptyState
              title={t('states.noResults')}
              action={
                <Button onClick={() => setFilters(DEFAULT_FILTERS)} testId={testIds.analyzer.resetFilters}>
                  {t('analyzer:filters.reset')}
                </Button>
              }
            />
          ) : (
            <ul className={styles.list} data-testid={testIds.analyzer.smellList}>
              {visible.map((smell) => (
                <FindingCard
                  key={smell.id}
                  smell={smell}
                  rule={rules.get(smell.ruleId)}
                  selected={smell.id === selectedId}
                  applying={smell.id === applyingId}
                  disabled={busy}
                  onLocate={onLocate}
                  onPreview={onPreview}
                  onApply={onApply}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
