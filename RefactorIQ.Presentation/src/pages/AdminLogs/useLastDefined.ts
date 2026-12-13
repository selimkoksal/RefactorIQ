import { useState } from 'react';

/**
 * Remembers the last defined value. useAsync clears its data whenever the page or a filter changes;
 * with this the previous rows stay on screen (dimmed) until the next page arrives, instead of the
 * table being replaced by a spinner on every click.
 */
export function useLastDefined<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value);
  // Adjusting state while rendering is React's documented way to keep a value from an earlier render.
  if (value !== undefined && value !== last) {
    setLast(value);
  }
  return value ?? last;
}
