import { Navigate, Outlet, useLocation } from 'react-router';
import { paths } from '../app/paths';
import { useAuth } from './AuthContext';
import { redirectStateFor } from './redirect';

/** Layout route for pages that need a signed-in user; everyone else is sent to /login. */
export function ProtectedRoute() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to={paths.login} replace state={redirectStateFor(location)} />;
  }
  return <Outlet />;
}
