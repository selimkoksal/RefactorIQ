import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import type { UserRole } from '../api/types';
import { testIds } from '../app/testIds';
import { EmptyState } from '../components/ui/EmptyState/EmptyState';
import { useAuth } from './AuthContext';

interface RequireRoleProps {
  role: UserRole;
  /** Content to protect; when omitted the component acts as a layout route and renders <Outlet />. */
  children?: ReactNode;
}

/** Shows an "access denied" message instead of the content when the user lacks the role. */
export function RequireRole({ role, children }: RequireRoleProps) {
  const { user } = useAuth();
  const { t } = useTranslation();

  if (user?.role !== role) {
    return (
      <EmptyState
        icon={<ShieldAlert aria-hidden="true" />}
        title={t('forbidden.title')}
        description={t('forbidden.description')}
        testId={testIds.ui.forbidden}
      />
    );
  }
  return children ?? <Outlet />;
}
