"use client";

import {
  QueryClient,
  type QueryKey,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ApiErrorBody, ApiResult, Page } from "./types";

/**
 * TanStack Query, behind the same small hook shapes the components use
 * (data / error / isLoading / refetch, mutate() resolving to an ApiResult).
 *
 * Freshness: seats and holds change under us, so nothing booking-related
 * trusts the cache. Default staleTime is 0 (every mount and focus refetches);
 * LIVE queries also poll while the tab is visible. Writes invalidate what
 * they touch. Only data that cannot change (a ticket's code) is cached long.
 */

export type ApiError = ApiErrorBody["error"];

/** How often on-screen live data (seat counts, holds, door lists) re-polls. */
export const LIVE_POLL_MS = 15_000;
const MAX_RETRIES = 2;

/** Thrown inside queryFn so TanStack sees a failure; carries the API envelope. */
export class ApiRequestError extends Error {
  constructor(
    readonly error: ApiError,
    readonly status: number,
  ) {
    super(error.message);
  }
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 0,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        // A 4xx is an answer, not a glitch: retrying a 404 or 403 only delays the message.
        retry: (count, err) => count < MAX_RETRIES && (!(err instanceof ApiRequestError) || err.status === 0 || err.status >= 500),
      },
    },
  });
}

const unwrap = async <T>(result: Promise<ApiResult<T>>): Promise<T> => {
  const res = await result;
  if (!res.ok) throw new ApiRequestError(res.error, res.status);
  return res.data;
};

const toApiError = (err: unknown): ApiError | undefined =>
  err instanceof ApiRequestError ? err.error : err ? { code: "INTERNAL", message: String(err) } : undefined;

export interface QueryOptions<T> {
  initialData?: T;
  /** Poll while visible: for numbers that move (seats, holds). */
  live?: boolean;
  staleMs?: number;
}

export interface QueryResult<T> {
  data: T | undefined;
  error: ApiError | undefined;
  /** No data yet and a request is in flight: show the skeleton. */
  isLoading: boolean;
  isFetching: boolean;
  refetch: () => void;
}

/** key null skips the request (e.g. waiting for the session). */
export function useApiQuery<T>(
  key: QueryKey | null,
  fetcher: (signal: AbortSignal) => Promise<ApiResult<T>>,
  options: QueryOptions<T> = {},
): QueryResult<T> {
  const query = useQuery({
    queryKey: key ?? ["__disabled"],
    queryFn: ({ signal }) => unwrap(fetcher(signal)),
    enabled: key !== null,
    initialData: options.initialData,
    // Server-rendered initialData is already old: refetch it on mount.
    initialDataUpdatedAt: options.initialData === undefined ? undefined : 0,
    staleTime: options.staleMs ?? 0,
    refetchInterval: options.live ? LIVE_POLL_MS : false,
    refetchIntervalInBackground: false,
  });
  return {
    data: query.data,
    error: toApiError(query.error),
    isLoading: key !== null && query.isPending,
    isFetching: query.isFetching,
    refetch: () => void query.refetch(),
  };
}

export interface ListResult<T> extends QueryResult<T[]> {
  hasMore: boolean;
  isFetchingMore: boolean;
  fetchMore: () => void;
}

/** Page-numbered lists (the API sends no total): more exists while the last page came back full. */
export function useApiList<T>(
  key: QueryKey | null,
  fetchPage: (page: number, signal: AbortSignal) => Promise<ApiResult<Page<T>>>,
  options: { initialPage?: Page<T>; live?: boolean } = {},
): ListResult<T> {
  const query = useInfiniteQuery({
    queryKey: key ?? ["__disabled"],
    queryFn: ({ pageParam, signal }) => unwrap(fetchPage(pageParam, signal)),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.items.length === last.limit ? last.page + 1 : undefined),
    enabled: key !== null,
    initialData: options.initialPage ? { pages: [options.initialPage], pageParams: [1] } : undefined,
    initialDataUpdatedAt: options.initialPage ? 0 : undefined,
    refetchInterval: options.live ? LIVE_POLL_MS : false,
    refetchIntervalInBackground: false,
  });
  return {
    data: query.data?.pages.flatMap((p) => p.items),
    error: toApiError(query.error),
    isLoading: key !== null && query.isPending,
    isFetching: query.isFetching,
    refetch: () => void query.refetch(),
    hasMore: query.hasNextPage,
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
}

export interface MutationResult<I, O> {
  mutate: (input: I) => Promise<ApiResult<O>>;
  isPending: boolean;
  error: ApiError | undefined;
  reset: () => void;
}

/**
 * One write. mutate() never throws: it resolves to the ApiResult so forms can
 * map field errors. On success, the listed query scopes are invalidated and
 * refetched before the promise resolves, so the next screen shows fresh data.
 */
export function useApiMutation<I, O>(
  fn: (input: I) => Promise<ApiResult<O>>,
  options: { onSuccess?: (data: O, input: I, client: QueryClient) => void; invalidates?: string[] } = {},
): MutationResult<I, O> {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: fn,
    onSuccess: async (res, input) => {
      if (!res.ok) return;
      options.onSuccess?.(res.data, input, client);
      await Promise.all((options.invalidates ?? []).map((scope) => client.invalidateQueries({ queryKey: [scope] })));
    },
  });
  const last = mutation.data;
  return {
    mutate: (input) => mutation.mutateAsync(input),
    isPending: mutation.isPending,
    error: last && !last.ok ? last.error : undefined,
    reset: mutation.reset,
  };
}
