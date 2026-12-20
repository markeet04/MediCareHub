import type { ApiError as ApiErrorBody, LoginResponse } from '@hp/shared';

/**
 * HTTP client. The access token lives only in memory; the refresh token is an
 * httpOnly cookie the browser sends to /api/auth/*. On a 401 the client
 * refreshes once (single-flight across concurrent requests) and retries.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown,
  ) {
    super(message);
  }

  /** Server-side error code (e.g. PASSWORD_CHANGE_REQUIRED) if present. */
  get code(): string | undefined {
    return (this.body as { code?: string } | null)?.code;
  }
}

type Listener = (session: LoginResponse | null) => void;

class SessionStore {
  private session: LoginResponse | null = null;
  private listeners = new Set<Listener>();

  get token(): string | null {
    return this.session?.accessToken ?? null;
  }
  get current(): LoginResponse | null {
    return this.session;
  }
  set(session: LoginResponse | null): void {
    this.session = session;
    rememberSignedIn(session !== null);
    this.listeners.forEach((l) => l(session));
  }
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const sessionStore = new SessionStore();

/**
 * Non-sensitive hint that this browser holds a refresh cookie (the cookie itself
 * is httpOnly and invisible to JS). Avoids a pointless 401 on every public page load.
 */
const SIGNED_IN_HINT = 'hp.signedIn';
function rememberSignedIn(value: boolean): void {
  try {
    if (value) localStorage.setItem(SIGNED_IN_HINT, '1');
    else localStorage.removeItem(SIGNED_IN_HINT);
  } catch {
    // Storage unavailable (private mode): fall back to always trying.
  }
}
function maybeSignedIn(): boolean {
  try {
    return localStorage.getItem(SIGNED_IN_HINT) === '1';
  } catch {
    return true;
  }
}

let refreshing: Promise<LoginResponse | null> | null = null;

/** Exchanges the refresh cookie for a new access token. Resolves null when signed out. */
export function refreshSession(): Promise<LoginResponse | null> {
  if (!maybeSignedIn()) {
    sessionStore.set(null);
    return Promise.resolve(null);
  }
  refreshing ??= (async () => {
    try {
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
      const session = res.ok ? ((await res.json()) as LoginResponse) : null;
      sessionStore.set(session);
      return session;
    } catch {
      sessionStore.set(null);
      return null;
    } finally {
      queueMicrotask(() => (refreshing = null));
    }
  })();
  return refreshing;
}

export type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  /** For public endpoints: never attach a token or refresh. */
  anonymous?: boolean;
}

function buildUrl(path: string, query?: Query): string {
  const url = `/api${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {};
  // FormData (file uploads) sets its own multipart boundary header.
  const isForm = opts.body instanceof FormData;
  if (opts.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (!opts.anonymous && sessionStore.token) headers.Authorization = `Bearer ${sessionStore.token}`;
  return fetch(buildUrl(path, opts.query), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
    credentials: 'same-origin',
  });
}

/** Authenticated file download (e.g. a lab report), returned as a blob. */
export async function apiBlob(path: string): Promise<Blob> {
  let res = await send(path, {});
  if (res.status === 401 && (await refreshSession())) res = await send(path, {});
  if (!res.ok) throw new ApiError(res.status, 'Could not open the file', null);
  return res.blob();
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  let res = await send(path, opts);
  if (res.status === 401 && !opts.anonymous && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession();
    if (refreshed) res = await send(path, opts);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const body: unknown = text ? safeJson(text) : null;
  if (!res.ok) {
    const b = body as Partial<ApiErrorBody> | null;
    const message = Array.isArray(b?.message) ? b.message.join('. ') : (b?.message ?? res.statusText ?? 'Request failed');
    throw new ApiError(res.status, capitalise(message), body);
  }
  return body as T;
}

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const capitalise = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** Human-readable message for any thrown value. */
export const errorMessage = (err: unknown): string =>
  err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Something went wrong';
