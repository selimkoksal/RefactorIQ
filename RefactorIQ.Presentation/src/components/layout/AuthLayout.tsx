import { Braces } from 'lucide-react';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { testIds } from '../../app/testIds';
import { Spinner } from '../ui/Spinner/Spinner';
import styles from './AuthLayout.module.css';
import { LanguageSwitcher } from './LanguageSwitcher';

/** Frame of the public pages (/login, /register): brand, language switch and a centred column. */
export function AuthLayout() {
  const { t } = useTranslation();

  return (
    <div className={styles.layout} data-testid={testIds.layout.authLayout}>
      <header className={styles.bar}>
        <span className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            <Braces />
          </span>
          {t('app.name')}
        </span>
        <LanguageSwitcher />
      </header>
      <main className={styles.main}>
        <p className={styles.tagline}>{t('app.tagline')}</p>
        <div className={styles.content}>
          <Suspense fallback={<Spinner block />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
