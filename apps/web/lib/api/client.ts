import { useSessionStore } from "../stores/session-store";
import { type ApiResult, isApiErrorBody, type SessionResponse, type User } from "./types";

/**
 * The one place that talks HTTP to the Kata API. Every service goes through
 * request(), so errors always come back as ApiResult values, never throws.
 *
 * In the browser calls go to same-origin "/api" (next.config rewrites it to
 * the API), which keeps the SameSite=Strict refresh cookie working. On the
 * server they go straight to API_URL.
 */
const API_BASE =
  typeof window === "undefined" ? (process.env.API_URL ?? "http://localhost:3000").replace(/\/$/, "") : "";

// ---------- session ----------
// The token lives in the Zustand session store, in memory only (docs/ARCHITECTURE.md §12).

export interface Session {
  token: string;
  user: User;
}

export const getAccessToken = () => useSessionStore.getState().token;
const MEMBER_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** Tells proxy.ts (which cannot read the /api/auth-scoped refresh cookie) to skip the start screen. Not a credential. */
function markMember(isMember: boolean) {
  if (typeof document === "undefined") return;
  document.cookie = `kata_member=1; path=/; SameSite=Lax; max-age=${isMember ? MEMBER_COOKIE_MAX_AGE_SECONDS : 0}`;
}

export const setSession = (next: Session | null) => {
  markMember(next !== null);
  useSessionStore.getState().setSession(next);
};

// ---------- requests ----------

export type Query = Record<string, string | number | undefined>;

export interface RequestOptions {
  body?: unknown;
  /** Sent as-is (an image upload); body is JSON-encoded otherwise. */
  rawBody?: Blob;
  query?: Query;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Server components only: cache the response this many seconds (Next data cache). */
  revalidate?: number;
}

type Method = "GET" | "POST" | "PUT" | "DELETE";

const toQueryString = (query?: Query) => {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
};

const networkError = <T>(): ApiResult<T> => ({
  ok: false,
  status: 0,
  error: { code: "NETWORK_ERROR", message: "Can't reach Kata right now. Check your connection." },
});

async function send<T>(method: Method, path: string, options: RequestOptions): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}${toQueryString(options.query)}`, {
      method,
      headers,
      body: options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
      credentials: "same-origin",
      signal: options.signal,
      ...(options.revalidate === undefined ? { cache: "no-store" as const } : { next: { revalidate: options.revalidate } }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    return networkError();
  }

  // 204 (logout, delete) has no body.
  const body: unknown = res.status === 204 ? undefined : await res.json().catch(() => undefined);
  if (res.ok) return { ok: true, status: res.status, data: body as T };

  const retryAfter = Number(res.headers.get("Retry-After"));
  const error = isApiErrorBody(body)
    ? body.error
    : { code: "INTERNAL" as const, message: "Something went wrong. Please try again." };
  return { ok: false, status: res.status, error, ...(retryAfter > 0 ? { retryAfterSeconds: retryAfter } : {}) };
}

// One refresh in flight at a time: ten parallel 401s share it.
let refreshing: Promise<ApiResult<SessionResponse>> | null = null;

/** Swaps the refresh cookie for a new access token (the API rotates the cookie). */
export function refreshSession(): Promise<ApiResult<SessionResponse>> {
  refreshing ??= send<SessionResponse>("POST", "/api/auth/refresh", {}).then((res) => {
    if (res.ok) setSession({ token: res.data.token, user: res.data.user });
    // Only a rejected cookie ends the session. A network blip, a 429 or a 5xx
    // keeps the user signed in; the next request simply tries again.
    else if (res.status === 401) setSession(null);
    refreshing = null;
    return res;
  });
  return refreshing;
}

const isAuthPath = (path: string) => path.startsWith("/api/auth/");

let restoring: Promise<unknown> | null = null;

/**
 * Restores the session from the refresh cookie once per tab. Requests await it,
 * so the first queries on a reload carry a token instead of bouncing off a 401
 * (child components fetch before the shell's effect would have run).
 */
export function restoreSession(): Promise<unknown> {
  const store = useSessionStore.getState();
  if (store.restore !== "idle") return restoring ?? Promise.resolve();
  store.setRestore("restoring");
  restoring = refreshSession().finally(() => useSessionStore.getState().setRestore("done"));
  return restoring;
}

/**
 * Access tokens last an hour. When one expires mid-session the API answers
 * 401; refresh once and replay the request, so callers never see it.
 */
export async function request<T>(method: Method, path: `/api/${string}`, options: RequestOptions = {}): Promise<ApiResult<T>> {
  if (typeof window !== "undefined" && !isAuthPath(path) && getAccessToken() === null) await restoreSession();
  const hadToken = getAccessToken() !== null;
  const res = await send<T>(method, path, options);
  if (res.ok || res.status !== 401 || !hadToken || isAuthPath(path)) return res;
  const refreshed = await refreshSession();
  return refreshed.ok ? send<T>(method, path, options) : res;
}

/** A fresh key per user action; reuse it only when retrying that same action. */
export const newIdempotencyKey = () => crypto.randomUUID();
