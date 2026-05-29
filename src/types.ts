/** Lightweight reference stored alongside a message. No data. */
export interface ArtifactRef {
  id: string;
  kind: string;
  meta: Record<string, unknown> | null;
}

/** Full artifact record as returned by the store. */
export interface ArtifactRecord<TData = unknown> {
  id: string;
  kind: string;
  /** The stored recipe (SQL string, S3 key, URL, or inline data for snapshots). */
  data: TData;
  meta: Record<string, unknown> | null;
  /** Optional snapshot of page 0, captured at creation time for fast first render. */
  snapshot: ArtifactPage | null;
  groupId: string | null;
  createdAt: number;
}

/** A page of rows returned from resolving a paginated artifact. */
export interface ArtifactPage {
  columns: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
  offset: number;
  limit: number;
}

/** Fetch one page of a paginated artifact — shared by server routes and UI hooks. */
export type FetchPageFn = (
  id: string,
  offset: number,
  limit: number,
) => Promise<ArtifactPage>;

/**
 * Passed to resolve() at page-fetch time.
 * offset/limit are always present; consumers inject additional deps (db, s3, etc.).
 */
export type ResolveContext = {
  offset: number;
  limit: number;
  [key: string]: unknown;
};

/** A parsed block from a stored assistant message string. */
export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "artifact"; id: string };
