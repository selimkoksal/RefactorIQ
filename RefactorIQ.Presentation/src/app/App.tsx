import { RouterProvider } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import { ToastProvider } from '../components/ui/Toast/ToastProvider';
import { router } from './router';

/** Composition root of the UI: notifications → session → routes. */
export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>
  );
}
