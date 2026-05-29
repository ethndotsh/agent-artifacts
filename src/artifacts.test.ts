import { describe, it, expect, beforeEach } from "bun:test";
import { z } from "zod";

import { AgentArtifacts, defineArtifact, createMemoryStore, ContentBuilder } from "./index.ts";
import type { ArtifactPage } from "./types.ts";

/** SQL dataset — recipe is a query string, resolved JIT against a fake DB. */
const SqlDataset = defineArtifact("sql-dataset", {
  schema: z.object({ sql: z.string().min(1) }),
  describe: ({ sql }) => `Query: ${sql}`,
  paginated: true,
  resolve: async ({ sql }, { offset, limit, db }) => {
    const fakeDb = db as FakeDb;
    return fakeDb.queryPage(sql, offset, limit);
  },
});

/** Vega-Lite chart — recipe is the spec itself (small enough to store inline). */
const VegaChart = defineArtifact("vega-chart", {
  schema: z.object({ spec: z.record(z.string(), z.unknown()) }),
  describe: ({ spec }) => `Chart: ${String(spec["title"] ?? "untitled")}`,
  paginated: false,
  resolve: async ({ spec }) => spec,
});

/** Inline snapshot dataset — recipe IS the data (no external resolution needed). */
const Snapshot = defineArtifact("snapshot", {
  schema: z.object({
    columns: z.array(z.string()),
    rows: z.array(z.record(z.string(), z.unknown())),
    totalRows: z.number(),
  }),
  describe: ({ totalRows }) => `Snapshot of ${totalRows} rows`,
  paginated: true,
  resolve: async (data, { offset, limit }) => ({
    columns: data.columns,
    rows: data.rows.slice(offset, offset + limit),
    totalRows: data.totalRows,
    offset,
    limit,
  }),
});

type FakeDb = {
  queryPage: (sql: string, offset: number, limit: number) => ArtifactPage;
};

function makeFakeDb(rowCount: number): FakeDb {
  const rows = Array.from({ length: rowCount }, (_, i) => ({
    id: String(i + 1),
    name: `Row ${i + 1}`,
    value: (i + 1) * 10,
  }));
  return {
    queryPage: (_sql, offset, limit) => ({
      columns: ["id", "name", "value"],
      rows: rows.slice(offset, offset + limit),
      totalRows: rowCount,
      offset,
      limit,
    }),
  };
}

describe("AgentArtifacts", () => {
  let artifacts: AgentArtifacts;
  const db = makeFakeDb(200);

  beforeEach(() => {
    artifacts = new AgentArtifacts(createMemoryStore(), [SqlDataset, VegaChart, Snapshot]);
  });

  describe("turn.create()", () => {
    it("returns the describe string to the model", async () => {
      const turn = artifacts.turn("thread-1");
      const { describe } = await turn.create(SqlDataset, { sql: "SELECT * FROM orders" });
      expect(describe).toBe("Query: SELECT * FROM orders");
    });

    it("returns the ref alongside describe", async () => {
      const turn = artifacts.turn("thread-1");
      const { describe, ref } = await turn.create(SqlDataset, { sql: "SELECT * FROM orders" });
      expect(describe).toBe("Query: SELECT * FROM orders");
      expect(ref.kind).toBe("sql-dataset");
      expect(ref.id).toBe(turn.refs[0]?.id);
    });

    it("respects a custom describe override", async () => {
      const turn = artifacts.turn("thread-1");
      const { describe } = await turn.create(
        SqlDataset,
        { sql: "SELECT * FROM orders" },
        { describe: "Found 42 orders" },
      );
      expect(describe).toBe("Found 42 orders");
    });

    it("appends an artifact ref to turn.content", async () => {
      const turn = artifacts.turn("thread-1");
      turn.content.text("Here are your results:");
      await turn.create(SqlDataset, { sql: "SELECT * FROM orders" });
      turn.content.text("Let me know if you need more.");

      const str = turn.content.toString();
      expect(str).toContain("<artifact id=");
      expect(str).toContain("Here are your results:");
      expect(str).toContain("Let me know if you need more.");
    });

    it("populates turn.refs", async () => {
      const turn = artifacts.turn("thread-1");
      await turn.create(SqlDataset, { sql: "SELECT * FROM orders" });
      await turn.create(VegaChart, { spec: { title: "Sales", mark: "bar" } });

      expect(turn.refs).toHaveLength(2);
      expect(turn.refs[0].kind).toBe("sql-dataset");
      expect(turn.refs[1].kind).toBe("vega-chart");
    });

    it("validates data against the schema", async () => {
      const turn = artifacts.turn("thread-1");
      await expect(turn.create(SqlDataset, { sql: "" })).rejects.toThrow();
    });

    it("deduplicates artifact refs with the same id", async () => {
      const turn = artifacts.turn("thread-1");
      const { ref } = await turn.create(SqlDataset, { sql: "SELECT 1" });
      turn.content.artifact(ref.id);

      const content = turn.content.toString();
      const matches = content.match(/<artifact id=/g);
      expect(matches).toHaveLength(1);
    });
  });

  describe("get()", () => {
    it("returns the stored record without resolving", async () => {
      const turn = artifacts.turn("thread-1");
      const { ref } = await turn.create(SqlDataset, { sql: "SELECT 1" });

      const record = await artifacts.get(ref.id);
      expect(record?.kind).toBe("sql-dataset");
      expect(record?.data).toEqual({ sql: "SELECT 1" });
    });

    it("returns null for unknown ids", async () => {
      expect(await artifacts.get("missing")).toBeNull();
    });
  });

  describe("getPage()", () => {
    it("resolves a paginated artifact via the definition", async () => {
      const turn = artifacts.turn("thread-1");
      await turn.create(SqlDataset, { sql: "SELECT * FROM orders" });
      const id = turn.refs[0].id;

      const page = await artifacts.getPage(id, 0, 10, { db });
      expect(page.columns).toEqual(["id", "name", "value"]);
      expect(page.rows).toHaveLength(10);
      expect(page.totalRows).toBe(200);
      expect(page.offset).toBe(0);
    });

    it("paginates correctly with offset", async () => {
      const turn = artifacts.turn("thread-1");
      await turn.create(SqlDataset, { sql: "SELECT * FROM orders" });
      const id = turn.refs[0].id;

      const page = await artifacts.getPage(id, 50, 10, { db });
      expect(page.offset).toBe(50);
      expect(page.rows[0].id).toBe("51");
    });

    it("serves from snapshot for page 0 when available", async () => {
      const snapshot: ArtifactPage = {
        columns: ["id", "name", "value"],
        rows: [{ id: "1", name: "Snapshot Row", value: 999 }],
        totalRows: 200,
        offset: 0,
        limit: 1,
      };

      const turn = artifacts.turn("thread-1");
      await turn.create(SqlDataset, { sql: "SELECT * FROM orders" }, { snapshot });
      const id = turn.refs[0].id;

      const page = await artifacts.getPage(id, 0, 1, { db });
      expect(page.rows[0].name).toBe("Snapshot Row");
    });

    it("falls through to resolver when snapshot doesn't cover the limit", async () => {
      const snapshot: ArtifactPage = {
        columns: ["id", "name", "value"],
        rows: [{ id: "1", name: "Snapshot Row", value: 999 }],
        totalRows: 200,
        offset: 0,
        limit: 1,
      };

      const turn = artifacts.turn("thread-1");
      await turn.create(SqlDataset, { sql: "SELECT * FROM orders" }, { snapshot });
      const id = turn.refs[0].id;

      const page = await artifacts.getPage(id, 0, 50, { db });
      expect(page.rows).toHaveLength(50);
      expect(page.rows[0].name).toBe("Row 1");
    });

    it("throws for non-paginated artifacts", async () => {
      const turn = artifacts.turn("thread-1");
      await turn.create(VegaChart, { spec: { title: "Sales" } });
      const id = turn.refs[0].id;

      await expect(artifacts.getPage(id, 0, 50, {})).rejects.toThrow("not paginated");
    });

    it("throws for unknown artifact id", async () => {
      await expect(artifacts.getPage("does-not-exist", 0, 50, {})).rejects.toThrow(
        "Artifact not found",
      );
    });
  });

  describe("getData()", () => {
    it("resolves a non-paginated artifact", async () => {
      const spec = { title: "Revenue", mark: "line", data: { values: [] } };
      const turn = artifacts.turn("thread-1");
      await turn.create(VegaChart, { spec });
      const id = turn.refs[0].id;

      const data = await artifacts.getData(id);
      expect(data).toEqual(spec);
    });
  });

  describe("list()", () => {
    it("returns refs for a group in creation order", async () => {
      const turn = artifacts.turn("thread-42");
      await turn.create(SqlDataset, { sql: "SELECT 1" });
      await turn.create(VegaChart, { spec: {} });

      const refs = await artifacts.list("thread-42");
      expect(refs).toHaveLength(2);
      expect(refs[0].kind).toBe("sql-dataset");
      expect(refs[1].kind).toBe("vega-chart");
    });

    it("isolates groups — does not return other threads' artifacts", async () => {
      const t1 = artifacts.turn("thread-A");
      const t2 = artifacts.turn("thread-B");
      await t1.create(SqlDataset, { sql: "SELECT 1" });
      await t2.create(VegaChart, { spec: {} });

      const refsA = await artifacts.list("thread-A");
      expect(refsA).toHaveLength(1);
      expect(refsA[0].kind).toBe("sql-dataset");
    });
  });

  describe("Snapshot artifact", () => {
    it("paginates from inline data without external deps", async () => {
      const rows = Array.from({ length: 100 }, (_, i) => ({ n: i }));
      const turn = artifacts.turn("thread-1");
      await turn.create(Snapshot, { columns: ["n"], rows, totalRows: 100 });
      const id = turn.refs[0].id;

      const page = await artifacts.getPage(id, 10, 5, {});
      expect(page.rows).toHaveLength(5);
      expect(page.rows[0].n).toBe(10);
      expect(page.totalRows).toBe(100);
    });
  });
});

describe("ContentBuilder", () => {
  it("round-trips through toString/parse", () => {
    const builder = new ContentBuilder();
    builder.text("Here are your results:");
    builder.artifact("abc-123");
    builder.text("All done.");

    const str = builder.toString();
    const blocks = ContentBuilder.parse(str);

    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toEqual({ type: "text", text: "Here are your results:" });
    expect(blocks[1]).toEqual({ type: "artifact", id: "abc-123" });
    expect(blocks[2]).toEqual({ type: "text", text: "All done." });
  });

  it("merges consecutive text deltas", () => {
    const builder = new ContentBuilder();
    builder.text("Hello");
    builder.text(", ");
    builder.text("world");

    expect(builder.parsed).toHaveLength(1);
    expect(builder.parsed[0]).toEqual({ type: "text", text: "Hello, world" });
  });

  it("does not merge text across an artifact ref", () => {
    const builder = new ContentBuilder();
    builder.text("Before");
    builder.artifact("id-1");
    builder.text("After");

    expect(builder.parsed).toHaveLength(3);
  });

  it("deduplicates artifact refs by id", () => {
    const builder = new ContentBuilder();
    builder.artifact("id-1");
    builder.artifact("id-1");
    builder.artifact("id-2");

    expect(builder.parsed.filter((b) => b.type === "artifact")).toHaveLength(2);
  });

  it("extracts artifact ids from a content string", () => {
    const str = 'Hello\n\n<artifact id="aaa"/>\n\nworld\n\n<artifact id="bbb"/>';
    expect(ContentBuilder.artifactIds(str)).toEqual(["aaa", "bbb"]);
  });

  it("handles content with no artifacts", () => {
    const str = "Just some plain text with no artifacts.";
    const blocks = ContentBuilder.parse(str);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual({ type: "text", text: str });
  });

  it("handles content with only an artifact ref", () => {
    const str = '<artifact id="solo"/>';
    const blocks = ContentBuilder.parse(str);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual({ type: "artifact", id: "solo" });
  });
});
