import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { RuleDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import { Badge, SeverityBadge } from '../../components/ui';
import { useLabels } from '../../i18n/useLabels';
import styles from './RuleCatalog.module.css';
import { RuleExample } from './RuleExample';

interface RuleCardProps {
  rule: RuleDto;
}

/**
 * Everything the catalog knows about one rule. Texts are translated by rule id and fall back to
 * the backend's English descriptor, so a rule added on the server shows up without a UI change.
 */
export function RuleCard({ rule }: RuleCardProps) {
  const { t } = useTranslation();
  const { ruleText, ruleSafetyCondition, ruleParameter, enumLabel } = useLabels();
  const titleId = useId();
  const parameters = Object.entries(rule.parameters);
  const hasExample = rule.exampleBefore.trim() !== '' || rule.exampleAfter.trim() !== '';

  return (
    <article className={styles.card} aria-labelledby={titleId} data-testid={testIds.rules.card(rule.id)}>
      <header className={styles.cardHeader}>
        <div className={styles.cardHeading}>
          <span className={styles.ruleId}>{rule.id}</span>
          <h2 id={titleId} className={styles.ruleName} data-testid={testIds.ruleCatalog.name(rule.id)}>
            {ruleText(rule.id, 'name', rule.name)}
          </h2>
        </div>
        <div className={styles.badges}>
          <Badge title={t('catalog:labels.category')}>{enumLabel('category', rule.category)}</Badge>
          <SeverityBadge severity={rule.severity} />
          <Badge tone={rule.supportsAutoFix ? 'success' : 'neutral'} testId={testIds.rules.autoFixBadge(rule.id)}>
            {rule.supportsAutoFix ? t('catalog:fixType.automatic') : t('catalog:fixType.suggestionOnly')}
          </Badge>
        </div>
      </header>

      <div className={styles.cardBody}>
        <p className={styles.description}>{ruleText(rule.id, 'description', rule.description)}</p>

        <div className={styles.details}>
          <section className={styles.detail}>
            <h3 className={styles.detailTitle}>{t('catalog:sections.rationale')}</h3>
            <p>{ruleText(rule.id, 'rationale', rule.rationale)}</p>
          </section>

          <section className={styles.detail}>
            <h3 className={styles.detailTitle}>{t('catalog:sections.detection')}</h3>
            <p>{ruleText(rule.id, 'detection', rule.detectionCriteria)}</p>
            {parameters.length > 0 && (
              <dl className={styles.parameters} data-testid={testIds.ruleCatalog.parameters(rule.id)}>
                {parameters.map(([name, value]) => (
                  <div key={name} className={styles.parameter}>
                    <dt>{ruleParameter(name)}</dt>
                    <dd className={styles.parameterValue}>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          <section className={styles.detail}>
            <h3 className={styles.detailTitle}>{t('catalog:sections.suggestion')}</h3>
            <p>{ruleText(rule.id, 'suggestion', rule.suggestion)}</p>
          </section>

          <section className={styles.detail}>
            <h3 className={styles.detailTitle}>
              {rule.supportsAutoFix ? t('catalog:sections.safety') : t('catalog:sections.autoFix')}
            </h3>
            {rule.supportsAutoFix ? (
              <>
                <p>{t('catalog:safety.intro')}</p>
                {rule.safetyConditions.length > 0 && (
                  <ul className={styles.safetyList} data-testid={testIds.ruleCatalog.safety(rule.id)}>
                    {rule.safetyConditions.map((condition, index) => (
                      <li key={index}>{ruleSafetyCondition(rule.id, index, condition)}</li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p>{t('catalog:fixType.suggestionOnlyNote')}</p>
            )}
          </section>
        </div>

        {hasExample && (
          <section className={styles.detail}>
            <h3 className={styles.detailTitle}>{t('catalog:sections.example')}</h3>
            <RuleExample rule={rule} />
          </section>
        )}
      </div>
    </article>
  );
}
