import type { ArtifactDefinition, PagedArtifactDefinition } from "./define.ts";
import type { ArtifactStore } from "./store.ts";
import { ArtifactTurn } from "./turn.ts";
import type { ArtifactPage, ArtifactRecord, ArtifactRef } from "./types.ts";

/**
 * The central object. Holds the store and all artifact definitions.
 * Owns JIT resolution — turning stored recipes into real data on demand.
 *
 * Create once at app init; call turn() for each agent run.
 */
export class AgentArtifacts {
  private readonly definitionsByKind: Map<string, ArtifactDefinition>;

  constructor(
    private readonly store: ArtifactStore,
    definitions: ArtifactDefinition[],
  ) {
    this.definitionsByKind = new Map(definitions.map((d) => [d.kind, d]));
  }

  /**
   * Create a scoped context for one agent run.
   *
   * @param groupId  Thread / session ID. All artifacts created in this
   *                 turn are associated with it for later listing.
   */
  turn(groupId: string): ArtifactTurn {
    return new ArtifactTurn(this.store, groupId);
  }

  /**
   * Resolve a paginated artifact to a page of rows.
   *
   * Called from your server-side pagination endpoint.
   * Inject whatever dependencies the definition's resolve() needs via ctx
   * (db connections, API clients, S3, etc.).
   *
   * Resolution order:
   *   1. Snapshot (if offset=0 and snapshot covers the requested limit) — instant
   *   2. definition.resolve(recipe, ctx) — live, real pagination at the source
   */
  async getPage(
    id: string,
    offset: number,
    limit: number,
    ctx: Record<string, unknown> = {},
  ): Promise<ArtifactPage> {
    const record = await this.store.get(id);
    if (!record) throw new Error(`Artifact not found: ${id}`);

    // Serve page 0 from the snapshot when it fully covers the request.
    if (record.snapshot && offset === 0 && limit <= record.snapshot.rows.length) {
      return {
        ...record.snapshot,
        rows: record.snapshot.rows.slice(0, limit),
        offset: 0,
        limit,
      };
    }

    const definition = this.definitionsByKind.get(record.kind);
    if (!definition) {
      throw new Error(`No definition registered for artifact kind: "${record.kind}"`);
    }
    if (!definition.paginated) {
      throw new Error(`Artifact kind "${record.kind}" is not paginated — use getData() instead`);
    }

    return (definition as PagedArtifactDefinition).resolve(record.data, {
      offset,
      limit,
      ...ctx,
    });
  }

  /**
   * Resolve a non-paginated artifact to its full data.
   * Use for charts, metrics, markdown — anything rendered whole.
   */
  async getData(
    id: string,
    ctx: Record<string, unknown> = {},
  ): Promise<unknown> {
    const record = await this.store.get(id);
    if (!record) throw new Error(`Artifact not found: ${id}`);

    const definition = this.definitionsByKind.get(record.kind);
    if (!definition) {
      throw new Error(`No definition registered for artifact kind: "${record.kind}"`);
    }

    return definition.resolve(record.data, { offset: 0, limit: 0, ...ctx });
  }

  /** Fetch a stored artifact record (recipe, snapshot, meta) without resolving it. */
  get(id: string): Promise<ArtifactRecord | null> {
    return this.store.get(id);
  }

  /** List lightweight refs for all artifacts in a group (thread/session). */
  list(groupId: string): Promise<ArtifactRef[]> {
    return this.store.list(groupId);
  }

  /** Delete an artifact by ID. */
  delete(id: string): Promise<void> {
    return this.store.delete(id);
  }
}
