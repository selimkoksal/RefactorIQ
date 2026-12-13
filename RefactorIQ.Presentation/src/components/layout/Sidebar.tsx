import { BookOpenText, Braces, History, LayoutDashboard, ScanSearch, ScrollText, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { useAuth } from '../../auth/AuthContext';
import { cx } from '../../utils/cx';
import styles from './Sidebar.module.css';

interface NavItem {
  to: string;
  /** Key under common:nav. */
  labelKey: 'dashboard' | 'analyzer' | 'history' | 'rules' | 'adminLogs';
  icon: LucideIcon;
  testId: string;
  /** Match the path exactly (needed for "/", which is a prefix of everything). */
  end?: boolean;
}

const MAIN_ITEMS: NavItem[] = [
  { to: paths.dashboard, labelKey: 'dashboard', icon: LayoutDashboard, testId: testIds.nav.dashboard, end: true },
  { to: paths.analyzer, labelKey: 'analyzer', icon: ScanSearch, testId: testIds.nav.analyzer },
  { to: paths.history, labelKey: 'history', icon: History, testId: testIds.nav.history },
  { to: paths.rules, labelKey: 'rules', icon: BookOpenText, testId: testIds.nav.rules },
];

const ADMIN_ITEMS: NavItem[] = [
  { to: paths.adminLogs, labelKey: 'adminLogs', icon: ScrollText, testId: testIds.nav.adminLogs },
];

function SidebarLink({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  const label = t(`nav.${item.labelKey}`);
  const Icon = item.icon;

  return (
    <li>
      <NavLink
        to={item.to}
        end={item.end}
        title={label}
        className={({ isActive }) => cx(styles.link, isActive && styles.active)}
        data-testid={item.testId}
      >
        <Icon aria-hidden="true" />
        <span className={styles.label}>{label}</span>
      </NavLink>
    </li>
  );
}

/** Primary navigation. The admin section is only rendered for administrators. */
export function Sidebar() {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();

  return (
    <aside className={styles.sidebar} data-testid={testIds.layout.sidebar}>
      <Link to={paths.dashboard} className={styles.brand}>
        <span className={styles.mark} aria-hidden="true">
          <Braces />
        </span>
        <span className={styles.brandName}>{t('app.name')}</span>
      </Link>
      <nav className={styles.nav} aria-label={t('nav.label')}>
        <ul className={styles.list}>
          {MAIN_ITEMS.map((item) => (
            <SidebarLink key={item.to} item={item} />
          ))}
        </ul>
        {isAdmin && (
          <>
            <div className={styles.separator} role="presentation" />
            <ul className={styles.list}>
              {ADMIN_ITEMS.map((item) => (
                <SidebarLink key={item.to} item={item} />
              ))}
            </ul>
          </>
        )}
      </nav>
    </aside>
  );
}
