import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './AuthContext';
import { redirectTarget } from './redirect';

/**
 * Layout route for /login and /register. As soon as a session exists (also right after a
 * successful login or registration) it redirects to the page the user originally asked for,
 * so the pages themselves never need to navigate.
 */
export function GuestRoute() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    return <Navigate to={redirectTarget(location.state)} replace />;
  }
  return <Outlet />;
}
