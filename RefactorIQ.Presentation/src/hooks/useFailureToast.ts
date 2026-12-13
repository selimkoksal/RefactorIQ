import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorCodes } from '../api/errorCodes';
import { isApiError, isStaleStateError } from '../api/http';
import { useToast } from '../components/ui/Toast/ToastContext';

/**
 * One reaction to a failed server operation on something the user is looking at, used by every
 * page that changes an analysis (apply, undo, delete):
 *  - 409 concurrency.conflict / refactoring.stale_preview → a warning that the screen was out of date;
 *  - anything else → the translated error (errors:<code>).
 * The returned function answers whether the data on screen must be loaded again: true for the
 * two 409s above and for a 404 (the item no longer exists).
 *
 *   const reportFailure = useFailureToast();
 *   try { ... } catch (error) { if (reportFailure(error)) reload(); }
 */
export function useFailureToast(): (error: unknown) => boolean {
  const { t } = useTranslation();
  const toast = useToast();

  return useCallback(
    (error: unknown) => {
      if (isStaleStateError(error)) {
        const isStalePreview = error.code === ErrorCodes.stalePreview;
        toast.warning(t(isStalePreview ? 'toast.stalePreviewReloaded' : 'toast.conflictReloaded'));
        return true;
      }
      toast.apiError(error);
      return isApiError(error) && error.status === 404;
    },
    [t, toast],
  );
}
