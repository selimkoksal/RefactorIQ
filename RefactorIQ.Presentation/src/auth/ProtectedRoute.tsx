import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { paths } from '../app/paths';
import { useAuth } from './AuthContext';
import { redirectStateFor } from './redirect';

/** Layout route for pages that need a signed-in user; everyone else is sent to /login. */
export function ProtectedRoute() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  // The return address is remembered only for a visitor who arrived signed out (a deep link). When a session
  // ends on this page (sign-out, expiry), the next person to sign in must not land on the previous user's page.
  const [arrivedSignedOut] = useState(!isAuthenticated);

  if (!isAuthenticated) {
    return <Navigate to={paths.login} replace state={arrivedSignedOut ? redirectStateFor(location) : undefined} />;
  }
  return <Outlet />;
}
