import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../app/testIds';
import { changeUiLanguage } from '../../i18n';
import { UI_LANGUAGES } from '../../i18n/languages';
import { cx } from '../../utils/cx';
import styles from './LanguageSwitcher.module.css';

/** EN / TR toggle. The choice is saved in localStorage and applied to <html lang> by i18n/index.ts. */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  return (
    <div className={styles.switcher} role="group" aria-label={t('language.label')} data-testid={testIds.languageSwitcher.root}>
      <Languages aria-hidden="true" />
      <div className={styles.options}>
        {UI_LANGUAGES.map((language) => {
          const selected = i18n.language === language.code;
          return (
            <button
              key={language.code}
              type="button"
              lang={language.code}
              className={cx(styles.option, selected && styles.selected)}
              aria-pressed={selected}
              aria-label={language.label}
              title={language.label}
              onClick={() => void changeUiLanguage(language.code)}
              data-testid={testIds.languageSwitcher.option(language.code)}
            >
              {language.code.toUpperCase()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
