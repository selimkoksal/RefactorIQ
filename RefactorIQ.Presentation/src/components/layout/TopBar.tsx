import { useTranslation } from 'react-i18next';
import { testIds } from '../../app/testIds';
import { LanguageSwitcher } from './LanguageSwitcher';
import styles from './TopBar.module.css';
import { UserMenu } from './UserMenu';

/** Header of the signed-in area: interface language switch and the account menu. */
export function TopBar() {
  const { t } = useTranslation();

  return (
    <header className={styles.topBar} data-testid={testIds.layout.topBar}>
      <span className={styles.tagline}>{t('app.tagline')}</span>
      <div className={styles.controls}>
        <LanguageSwitcher />
        <UserMenu />
      </div>
    </header>
  );
}
