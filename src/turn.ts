import { ContentBuilder } from "./content.ts";
import type { ArtifactDefinition } from "./define.ts";
import type { ArtifactStore } from "./store.ts";
import type { ArtifactPage, ArtifactRef } from "./types.ts";

export interface CreateOptions {
  /**
   * Override the describe string sent to the model.
   * Defaults to definition.describe(data).
   * Useful when you've already executed a query and can report real counts.
   */
  describe?: string;
  /**
   * Page-0 snapshot captured at tool-call time.
   * Stored alongside the recipe for fast first render and staleness detection.
   */
  snapshot?: ArtifactPage | null;
  /** Additional metadata stored with the artifact. */
  meta?: Record<string, unknown> | null;
}

export interface CreateResult {
  /** Tool output for the model. */
  describe: string;
  /** Lightweight ref to persist alongside the message. */
  ref: ArtifactRef;
}

/**
 * Scoped context for a single agent run.
 *
 * - Call turn.content.text(delta) as text streams from the model.
 * - Call turn.create(Definition, data) inside tool execute() handlers.
 * - After the run: persist turn.content.toString() as the message content
 *   and turn.refs as lightweight artifact metadata.
 */
export class ArtifactTurn {
  /** The message content being assembled. Feed text deltas here as they stream. */
  readonly content: ContentBuilder = new ContentBuilder();

  /** Refs for all artifacts created this turn. Persist alongside the message. */
  readonly refs: ArtifactRef[] = [];

  constructor(
    private readonly store: ArtifactStore,
    private readonly groupId: string,
  ) {}

  /**
   * Create an artifact from inside a tool's execute() function.
   *
   * Stores the recipe in the store, appends an artifact ref to the message
   * content at the current position, and returns the describe string plus ref.
   *
   * @returns `{ describe, ref }` — use `describe` as the tool output for the model.
   */
  async create<TData>(
    definition: ArtifactDefinition<TData>,
    data: TData,
    opts: CreateOptions = {},
  ): Promise<CreateResult> {
    const parsed = definition.schema.parse(data);

    const ref = await this.store.create({
      kind: definition.kind,
      data: parsed,
      meta: opts.meta ?? null,
      groupId: this.groupId,
      snapshot: opts.snapshot ?? null,
    });

    this.refs.push(ref);
    this.content.artifact(ref.id);

    const describe = opts.describe ?? definition.describe(parsed);
    return { describe, ref };
  }
}
