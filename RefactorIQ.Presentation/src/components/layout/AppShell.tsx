import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { testIds } from '../../app/testIds';
import { Spinner } from '../ui/Spinner/Spinner';
import styles from './AppShell.module.css';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const MAIN_ID = 'main-content';

/** Frame of every signed-in page: sidebar on the left, top bar, and the routed page in <main>. */
export function AppShell() {
  const { t } = useTranslation();

  return (
    <div className={styles.shell} data-testid={testIds.layout.shell}>
      <a href={`#${MAIN_ID}`} className={styles.skipLink}>
        {t('nav.skipToContent')}
      </a>
      <Sidebar />
      <div className={styles.column}>
        <TopBar />
        <main id={MAIN_ID} className={styles.main} tabIndex={-1} data-testid={testIds.layout.main}>
          <div className={styles.content}>
            {/* Pages are loaded on demand (see app/router.tsx). */}
            <Suspense fallback={<Spinner block />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
