import { useCallback, useMemo, useState } from 'react';
import { isApiError } from '../../api/http';

/** Field messages of a 400 response, split into the ones that belong to a form field and the rest. */
export interface ServerValidation<F extends string> {
  fields: Partial<Record<F, string>>;
  other: string[];
}

/** "$.userName", "UserName" and "request.userName" all name the form field `userName`. */
function fieldNameOf(key: string): string {
  const lastSegment = key.split('.').pop() ?? key;
  return lastSegment.toLowerCase();
}

/**
 * Reads the `errors` map of a ProblemDetails response ({ fieldName: [messages] }).
 * The backend messages are English; they are shown as the fallback because the
 * client-side checks normally catch the same problems first with a translated text.
 */
export function splitValidationErrors<F extends string>(error: unknown, fields: readonly F[]): ServerValidation<F> {
  const result: ServerValidation<F> = { fields: {}, other: [] };
  if (!isApiError(error) || !error.errors) {
    return result;
  }
  for (const [key, messages] of Object.entries(error.errors)) {
    // The body comes from the network: tolerate a value that is not the expected string array.
    const list: unknown[] = Array.isArray(messages) ? messages : [messages];
    const text = list
      .filter((message): message is string => typeof message === 'string' && message.trim() !== '')
      .join(' ');
    if (text === '') {
      continue;
    }
    const name = fieldNameOf(key);
    const field = fields.find((candidate) => candidate.toLowerCase() === name);
    if (field === undefined) {
      result.other.push(text);
    } else {
      result.fields[field] = result.fields[field] ? `${result.fields[field]} ${text}` : text;
    }
  }
  return result;
}

export interface ServerErrors<F extends string> {
  /** The error of the last failed submit, or null. */
  error: unknown;
  /** Stores the error caught from the API call. */
  report: (error: unknown) => void;
  /** Forgets the error (called when the form is submitted again). */
  clear: () => void;
  /** Hides the server message of a field once the user changes that field. */
  markEdited: (field: F) => void;
  /** True while the server message of `field` is still about the value on screen. */
  isCurrent: (field: F) => boolean;
  /** Backend validation message for a field, if any and not yet edited. */
  fieldMessage: (field: F) => string | undefined;
  /** Backend validation messages that do not belong to a field of this form. */
  otherMessages: string[];
}

/**
 * Keeps the server-side failure of a form. `fields` must be a constant list (declare it at module level).
 */
export function useServerErrors<F extends string>(fields: readonly F[]): ServerErrors<F> {
  const [error, setError] = useState<unknown>(null);
  const [edited, setEdited] = useState<readonly F[]>([]);

  const report = useCallback((caught: unknown) => {
    setError(caught);
    setEdited([]);
  }, []);

  const clear = useCallback(() => {
    setError(null);
    setEdited([]);
  }, []);

  const markEdited = useCallback((field: F) => {
    setEdited((current) => (current.includes(field) ? current : [...current, field]));
  }, []);

  const validation = useMemo(() => splitValidationErrors(error, fields), [error, fields]);

  return {
    error,
    report,
    clear,
    markEdited,
    isCurrent: (field) => !edited.includes(field),
    fieldMessage: (field) => (edited.includes(field) ? undefined : validation.fields[field]),
    otherMessages: validation.other,
  };
}
