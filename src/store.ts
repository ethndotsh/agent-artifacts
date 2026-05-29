import type { ArtifactRef, ArtifactRecord, ArtifactPage } from "./types.ts";

export interface CreateArtifactInput {
  kind: string;
  /** The recipe — SQL string, S3 key, URL, or inline data. Stored as-is. */
  data: unknown;
  meta?: Record<string, unknown> | null;
  groupId?: string | null;
  /** Optional page-0 snapshot for fast first render and staleness detection. */
  snapshot?: ArtifactPage | null;
}

/**
 * Minimal storage contract. Implement this against any backend:
 * SQLite, Postgres, Redis, in-memory, etc.
 *
 * Resolution (turning recipes into real data) lives in AgentArtifacts,
 * not in the store. The store only cares about persistence.
 */
export interface ArtifactStore {
  create(input: CreateArtifactInput): Promise<ArtifactRef>;
  get(id: string): Promise<ArtifactRecord | null>;
  list(groupId: string): Promise<ArtifactRef[]>;
  delete(id: string): Promise<void>;
}

/**
 * A simple Map-backed store. Good for tests, prototypes, and single-process apps.
 * Swap for a persistent adapter in production.
 */
export function createMemoryStore(): ArtifactStore {
  const entries = new Map<string, ArtifactRecord>();

  return {
    async create(input) {
      const id = crypto.randomUUID();
      const record: ArtifactRecord = {
        id,
        kind: input.kind,
        data: input.data,
        meta: input.meta ?? null,
        snapshot: input.snapshot ?? null,
        groupId: input.groupId ?? null,
        createdAt: Date.now(),
      };
      entries.set(id, record);
      return { id, kind: input.kind, meta: input.meta ?? null };
    },

    async get(id) {
      return entries.get(id) ?? null;
    },

    async list(groupId) {
      const refs: ArtifactRef[] = [];
      for (const record of entries.values()) {
        if (record.groupId === groupId) {
          refs.push({ id: record.id, kind: record.kind, meta: record.meta });
        }
      }
      return refs.sort((a, b) => {
        const ta = entries.get(a.id)!.createdAt;
        const tb = entries.get(b.id)!.createdAt;
        return ta - tb;
      });
    },

    async delete(id) {
      entries.delete(id);
    },
  };
}
