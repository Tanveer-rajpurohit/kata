import { type ApiResult, isApiErrorBody } from "./types";

/**
 * The one place that talks HTTP to the Kata API. Every service goes through
 * request(), so errors always come back as ApiResult values, never throws.
 *
 * Base URL: same-origin "/api" by default (the API sends no CORS headers);
 * set NEXT_PUBLIC_API_URL to call it directly.
 */
const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

// Access token lives in memory only (docs/ARCHITECTURE.md §12): XSS can't read
// it from storage, and the httpOnly refresh cookie restores it after a reload.
let accessToken: string | null = null;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const getAccessToken = () => accessToken;

export type Query = Record<string, string | number | undefined>;

export interface RequestOptions {
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

const toQueryString = (query?: Query) => {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
};

export async function request<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: `/api/${string}`,
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}${toQueryString(options.query)}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // The refresh-token cookie is httpOnly; include it on same-site calls.
      credentials: "include",
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    return { ok: false, status: 0, error: { code: "NETWORK_ERROR", message: "Can't reach Kata right now. Check your connection." } };
  }

  // 204 (logout, delete) has no body.
  const body: unknown = res.status === 204 ? undefined : await res.json().catch(() => undefined);
  if (res.ok) return { ok: true, status: res.status, data: body as T };

  const retryAfter = Number(res.headers.get("Retry-After"));
  const error = isApiErrorBody(body)
    ? body.error
    : { code: "INTERNAL" as const, message: "Something went wrong. Please try again." };
  return { ok: false, status: res.status, error, ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterSeconds: retryAfter } : {}) };
}

/** A fresh key per user action; reuse it only when retrying that same action. */
export const newIdempotencyKey = () => crypto.randomUUID();
