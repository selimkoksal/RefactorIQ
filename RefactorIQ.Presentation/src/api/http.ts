import { getSession } from '../auth/sessionStore';
import { ErrorCodes } from './errorCodes';
import type { ProblemDetails } from './types';

/*
 * The only place that calls fetch(). Adds the bearer token, serialises JSON, turns every failure
 * into an ApiError with a stable `code`, and reports 401 responses so the app can sign the user out.
 */

/** Codes produced by the client itself when the server did not send a ProblemDetails `code`. */
export const ClientErrorCodes = {
  network: 'generic.network',
  unknown: 'generic.unknown',
  notFound: 'generic.not_found',
  requestTimeout: 'generic.request_timeout',
  payloadTooLarge: 'generic.payload_too_large',
  tooManyRequests: 'generic.too_many_requests',
  serverUnavailable: 'generic.server_unavailable',
} as const;

interface ApiErrorInit {
  status: number;
  code: string;
  detail?: string;
  title?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
  sessionEnded?: boolean;
}

export class ApiError extends Error {
  /** HTTP status; 0 when the request never reached the server. */
  readonly status: number;
  /** Stable machine-readable code — translate it with `errors:<code>`. */
  readonly code: string;
  /** English explanation from the backend (may be empty). Used as translation fallback. */
  readonly detail: string;
  readonly title: string;
  readonly traceId: string | undefined;
  /** Field validation messages for 400 responses: { fieldName: [messages] }. */
  readonly errors: Readonly<Record<string, string[]>> | undefined;
  /** True when this 401 already signed the user out (AuthProvider showed the "session expired" toast). */
  readonly sessionEnded: boolean;

  constructor(init: ApiErrorInit) {
    super(init.detail || init.title || init.code);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    this.detail = init.detail ?? '';
    this.title = init.title ?? '';
    this.traceId = init.traceId;
    this.errors = init.errors;
    this.sessionEnded = init.sessionEnded ?? false;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/**
 * True for the two 409 answers that mean "what you are looking at is out of date"
 * (concurrency.conflict, refactoring.stale_preview): show a toast and reload the analysis.
 */
export function isStaleStateError(error: unknown): error is ApiError {
  return (
    isApiError(error) &&
    error.status === 409 &&
    (error.code === ErrorCodes.concurrencyConflict || error.code === ErrorCodes.stalePreview)
  );
}

/** True for the error thrown when a request was cancelled through its AbortSignal. */
export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  /** Appended as query string; undefined, null and empty values are skipped. */
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
}

export interface DownloadedFile {
  blob: Blob;
  /** File name from Content-Disposition, if the server sent one. */
  fileName: string | undefined;
}

let unauthorizedHandler: (() => void) | null = null;

/** Registered by AuthProvider: called when a request that carried a token comes back 401. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function buildUrl(path: string, query: RequestOptions['query']): string {
  if (!query) {
    return path;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const queryString = params.toString();
  return queryString ? `${path}?${queryString}` : path;
}

function fallbackCode(status: number, hasFieldErrors: boolean): string {
  if (status === 400 && hasFieldErrors) return ErrorCodes.validationFailed;
  if (status === 401) return ErrorCodes.unauthenticated;
  if (status === 403) return ErrorCodes.forbidden;
  if (status === 404) return ClientErrorCodes.notFound;
  if (status === 408) return ClientErrorCodes.requestTimeout;
  if (status === 413) return ClientErrorCodes.payloadTooLarge;
  if (status === 429) return ClientErrorCodes.tooManyRequests;
  if (status >= 500) return ClientErrorCodes.serverUnavailable;
  return ClientErrorCodes.unknown;
}

async function readProblem(response: Response): Promise<ProblemDetails> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('json')) {
    return {};
  }
  try {
    const body: unknown = await response.json();
    return typeof body === 'object' && body !== null ? (body as ProblemDetails) : {};
  } catch {
    return {};
  }
}

async function toApiError(response: Response, sessionEnded: boolean): Promise<ApiError> {
  const problem = await readProblem(response);
  const hasFieldErrors = problem.errors !== undefined && Object.keys(problem.errors).length > 0;
  return new ApiError({
    status: response.status,
    code: typeof problem.code === 'string' && problem.code ? problem.code : fallbackCode(response.status, hasFieldErrors),
    detail: problem.detail,
    title: problem.title,
    traceId: problem.traceId,
    errors: problem.errors,
    sessionEnded,
  });
}

async function send(method: string, path: string, body: unknown, options: RequestOptions = {}): Promise<Response> {
  const headers = new Headers({ Accept: 'application/json' });
  const token = getSession()?.token;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: options.signal,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new ApiError({ status: 0, code: ClientErrorCodes.network });
  }

  if (response.ok) {
    return response;
  }
  // A 401 on a request that carried our token means the session is no longer valid.
  const sessionEnded = response.status === 401 && Boolean(token);
  if (sessionEnded) {
    unauthorizedHandler?.();
  }
  throw await toApiError(response, sessionEnded);
}

async function readJson<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function fileNameFromDisposition(header: string | null): string | undefined {
  if (!header) {
    return undefined;
  }
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // Malformed encoding: fall back to the plain file name below.
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header);
  return (plain?.[1] ?? plain?.[2])?.trim() || undefined;
}

export const http = {
  async get<T>(path: string, options?: RequestOptions): Promise<T> {
    return readJson<T>(await send('GET', path, undefined, options));
  },

  async post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return readJson<T>(await send('POST', path, body ?? {}, options));
  },

  async delete(path: string, options?: RequestOptions): Promise<void> {
    await send('DELETE', path, undefined, options);
  },

  /** Fetches a file with the bearer header (a plain link could not send it). */
  async download(path: string, options?: RequestOptions): Promise<DownloadedFile> {
    const response = await send('GET', path, undefined, options);
    return {
      blob: await response.blob(),
      fileName: fileNameFromDisposition(response.headers.get('content-disposition')),
    };
  },
};
