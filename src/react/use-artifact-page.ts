import { useCallback, useEffect, useRef, useState } from "react";
import type { ArtifactPage, FetchPageFn } from "../types.ts";

export type { FetchPageFn };

export interface UseArtifactPageOptions {
  fetch: FetchPageFn;
  offset: number;
  limit: number;
}

export interface UseArtifactPageResult {
  data: ArtifactPage | null;
  loading: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Fetch one page of a paginated artifact.
 *
 * Does not cache — wrap with React Query / SWR if you need caching.
 * Accepts any fetch function, so you can use your own HTTP client.
 *
 * @example
 * const { data, loading } = useArtifactPage(id, {
 *   fetch: (id, offset, limit) =>
 *     fetch(`/api/artifacts/${id}/page?offset=${offset}&limit=${limit}`)
 *       .then(r => r.json()),
 *   offset: 0,
 *   limit: 50,
 * })
 */
export function useArtifactPage(
  id: string | null,
  options: UseArtifactPageOptions,
): UseArtifactPageResult {
  const [data, setData] = useState<ArtifactPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const fetchRef = useRef(options.fetch);
  fetchRef.current = options.fetch;

  const load = useCallback(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchRef
      .current(id, options.offset, options.limit)
      .then((page) => {
        if (!cancelled) {
          setData(page);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, options.offset, options.limit]);

  useEffect(() => {
    return load();
  }, [load]);

  return { data, loading, error, refetch: load };
}
