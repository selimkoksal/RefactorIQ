import { useTranslation } from 'react-i18next';
import type { RuleDto } from '../../api/types';
import { testIds } from '../../app/testIds';
import { cx } from '../../utils/cx';
import styles from './RuleCatalog.module.css';

interface RuleExampleProps {
  rule: Pick<RuleDto, 'id' | 'exampleBefore' | 'exampleAfter'>;
}

/**
 * The rule's before/after example, side by side. Plain <pre> blocks keep the catalog light:
 * the page shows several rules at once and does not need to load the Monaco editor.
 */
export function RuleExample({ rule }: RuleExampleProps) {
  const { t } = useTranslation();

  return (
    <div className={styles.examples}>
      <figure className={styles.example}>
        <figcaption className={styles.exampleCaption}>{t('catalog:example.before')}</figcaption>
        {/* tabIndex lets keyboard users scroll a block that is wider than its column. */}
        <pre className={cx(styles.code, styles.codeBefore)} tabIndex={0} data-testid={testIds.ruleCatalog.exampleBefore(rule.id)}>
          <code>{rule.exampleBefore}</code>
        </pre>
      </figure>
      <figure className={styles.example}>
        <figcaption className={styles.exampleCaption}>{t('catalog:example.after')}</figcaption>
        <pre className={cx(styles.code, styles.codeAfter)} tabIndex={0} data-testid={testIds.ruleCatalog.exampleAfter(rule.id)}>
          <code>{rule.exampleAfter}</code>
        </pre>
      </figure>
    </div>
  );
}
