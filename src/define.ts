import type { ZodType } from "zod";
import type { ArtifactPage, ResolveContext } from "./types.ts";

/**
 * A paginated artifact definition. resolve() returns an ArtifactPage.
 * Use for datasets, tables — anything the client will page through.
 */
export interface PagedArtifactDefinition<TData = unknown> {
  readonly kind: string;
  readonly schema: ZodType<TData>;
  readonly paginated: true;
  describe(data: TData): string;
  resolve(data: TData, ctx: ResolveContext): Promise<ArtifactPage>;
}

/**
 * A non-paginated artifact definition. resolve() returns the full data.
 * Use for charts, metrics, markdown — anything rendered whole.
 */
export interface DataArtifactDefinition<TData = unknown, TResolved = unknown> {
  readonly kind: string;
  readonly schema: ZodType<TData>;
  readonly paginated: false;
  describe(data: TData): string;
  resolve(data: TData, ctx: ResolveContext): Promise<TResolved>;
}

export type ArtifactDefinition<TData = unknown, TResolved = unknown> =
  | PagedArtifactDefinition<TData>
  | DataArtifactDefinition<TData, TResolved>;

type PagedOptions<TData> = {
  schema: ZodType<TData>;
  describe: (data: TData) => string;
  paginated?: true;
  resolve: (data: TData, ctx: ResolveContext) => Promise<ArtifactPage>;
};

type DataOptions<TData, TResolved> = {
  schema: ZodType<TData>;
  describe: (data: TData) => string;
  paginated: false;
  resolve: (data: TData, ctx: ResolveContext) => Promise<TResolved>;
};

export function defineArtifact<TData>(
  kind: string,
  options: PagedOptions<TData>,
): PagedArtifactDefinition<TData>;

export function defineArtifact<TData, TResolved>(
  kind: string,
  options: DataOptions<TData, TResolved>,
): DataArtifactDefinition<TData, TResolved>;

export function defineArtifact(
  kind: string,
  options: PagedOptions<unknown> | DataOptions<unknown, unknown>,
): ArtifactDefinition {
  return {
    kind,
    schema: options.schema,
    paginated: options.paginated !== false,
    describe: options.describe,
    resolve: options.resolve,
  } as ArtifactDefinition;
}
