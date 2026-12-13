import { Eye, Wand2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CodeSmellDto, RuleDto } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Badge, Button, SeverityBadge } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import { cx } from '../../../utils/cx';
import { automaticSuggestion, hasPendingFix } from '../analyzerModel';
import styles from './Findings.module.css';
import { SuggestionState } from './SuggestionState';

export interface FindingCardProps {
  smell: CodeSmellDto;
  /** Catalogue entry of the rule: only used as fallback text when a translation is missing. */
  rule: RuleDto | undefined;
  selected: boolean;
  /** True while this finding's fix is being applied. */
  applying: boolean;
  /** True while any server operation runs: the fix buttons are blocked. */
  disabled: boolean;
  onLocate: (smell: CodeSmellDto) => void;
  onPreview: (smell: CodeSmellDto) => void;
  onApply: (smell: CodeSmellDto) => void;
}

/** One finding: what was found and where, why it matters, and the state of its fix. */
export function FindingCard({ smell, rule, selected, applying, disabled, onLocate, onPreview, onApply }: FindingCardProps) {
  const { t } = useTranslation();
  const { enumLabel, reason, ruleText, smellMessage } = useLabels();
  const position = `${smell.startLine}:${smell.startColumn}`;
  const rationale = ruleText(smell.ruleId, 'rationale', rule?.rationale ?? '');
  const automatic = automaticSuggestion(smell);
  // The backend text of the suggestion is the fallback when the rule has no translation.
  const advice = ruleText(smell.ruleId, 'suggestion', smell.suggestions[0]?.description ?? rule?.suggestion ?? '');
  const isFixed = smell.status === 'Fixed';

  return (
    <li
      className={cx(styles.card, selected && styles.selected)}
      aria-current={selected ? 'true' : undefined}
      data-severity={smell.severity}
      data-testid={testIds.analyzer.smellItem(smell.id)}
    >
      <button
        type="button"
        className={styles.locate}
        title={t('analyzer:position.goTo', { position })}
        onClick={() => onLocate(smell)}
        data-testid={testIds.analyzer.smellGoTo(smell.id)}
      >
        <span className={styles.rule}>
          <code className={styles.ruleId}>{smell.ruleId}</code>
          <span className={styles.ruleName}>{ruleText(smell.ruleId, 'name', smell.ruleName)}</span>
        </span>
        <span className={styles.position} aria-hidden="true">
          {position}
        </span>
        <span className="sr-only">
          {t('analyzer:position.label', { line: smell.startLine, column: smell.startColumn })}
        </span>
      </button>

      <div className={styles.badges}>
        <SeverityBadge severity={smell.severity} />
        <Badge tone="neutral">{enumLabel('category', smell.category)}</Badge>
        <Badge tone={isFixed ? 'success' : 'neutral'} testId={testIds.analyzer.smellStatus(smell.id)}>
          {enumLabel('smellStatus', smell.status)}
        </Badge>
        <Badge tone={smell.isAutoFixable ? 'accent' : 'neutral'} testId={testIds.analyzer.smellAutoFix(smell.id)}>
          {smell.isAutoFixable ? t('analyzer:finding.autoFix') : t('analyzer:finding.noAutoFix')}
        </Badge>
      </div>

      <p className={styles.message}>{smellMessage(smell)}</p>
      <pre className={styles.snippet}>{smell.snippet}</pre>

      {!smell.isAutoFixable && smell.notFixableReason !== null && (
        <p className={styles.reason} data-testid={testIds.analyzer.smellReason(smell.id)}>
          {reason(smell.notFixableReason)}
        </p>
      )}

      {smell.suggestions.map((suggestion) => (
        <SuggestionState key={suggestion.id} smellId={smell.id} suggestion={suggestion} />
      ))}

      <details className={styles.details} data-testid={testIds.analyzer.smellDetails(smell.id)}>
        <summary className={styles.detailsSummary}>{t('analyzer:finding.details')}</summary>
        <dl className={styles.detailsBody}>
          {rationale && (
            <div>
              <dt>{t('analyzer:finding.rationale')}</dt>
              <dd>{rationale}</dd>
            </div>
          )}
          {advice && (
            <div>
              <dt>{t('analyzer:finding.suggestion')}</dt>
              <dd>{advice}</dd>
            </div>
          )}
          {automatic?.suggestedSnippet && (
            <div>
              <dt>{t('analyzer:finding.suggestedCode')}</dt>
              <dd>
                <pre className={styles.snippet}>{automatic.suggestedSnippet}</pre>
              </dd>
            </div>
          )}
        </dl>
      </details>

      {hasPendingFix(smell) && (
        <div className={styles.cardActions}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Eye />}
            disabled={disabled}
            onClick={() => onPreview(smell)}
            testId={testIds.analyzer.smellPreview(smell.id)}
          >
            {t('analyzer:finding.previewFix')}
          </Button>
          <Button
            size="sm"
            icon={<Wand2 />}
            loading={applying}
            disabled={disabled}
            onClick={() => onApply(smell)}
            testId={testIds.analyzer.smellApply(smell.id)}
          >
            {t('analyzer:finding.applyFix')}
          </Button>
        </div>
      )}
    </li>
  );
}
