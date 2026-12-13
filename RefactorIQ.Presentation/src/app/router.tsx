import { lazy } from 'react';
import { createBrowserRouter } from 'react-router';
import { GuestRoute } from '../auth/GuestRoute';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { RequireRole } from '../auth/RequireRole';
import { AppShell } from '../components/layout/AppShell';
import { AuthLayout } from '../components/layout/AuthLayout';

// Each page is its own chunk (the page file must keep its default export). This keeps Monaco,
// which only the analyzer pages import, out of the first load.
const LoginPage = lazy(() => import('../pages/Login/LoginPage'));
const RegisterPage = lazy(() => import('../pages/Register/RegisterPage'));
const DashboardPage = lazy(() => import('../pages/Dashboard/DashboardPage'));
const AnalyzerPage = lazy(() => import('../pages/Analyzer/AnalyzerPage'));
const RefactorPreviewPage = lazy(() => import('../pages/RefactorPreview/RefactorPreviewPage'));
const HistoryPage = lazy(() => import('../pages/History/HistoryPage'));
const RuleCatalogPage = lazy(() => import('../pages/RuleCatalog/RuleCatalogPage'));
const AdminLogsPage = lazy(() => import('../pages/AdminLogs/AdminLogsPage'));
const NotFoundPage = lazy(() => import('../pages/NotFound/NotFoundPage'));

/*
 * Route map (paths are also listed in app/paths.ts):
 *   public   /login, /register                      GuestRoute → AuthLayout
 *   private  /, /analyzer, /analyzer/:id,
 *            /analyzer/:id/preview, /history,
 *            /rules, /admin/logs (Admin), *          ProtectedRoute → AppShell
 * The guards only decide what to render; the API enforces authentication and roles.
 */
export const router = createBrowserRouter([
  {
    element: <GuestRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'analyzer', element: <AnalyzerPage /> },
          { path: 'analyzer/:id', element: <AnalyzerPage /> },
          { path: 'analyzer/:id/preview', element: <RefactorPreviewPage /> },
          { path: 'history', element: <HistoryPage /> },
          { path: 'rules', element: <RuleCatalogPage /> },
          {
            element: <RequireRole role="Admin" />,
            children: [{ path: 'admin/logs', element: <AdminLogsPage /> }],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
