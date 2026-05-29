import {
  AgentArtifacts,
  createMemoryStore,
  defineArtifact,
  type ArtifactPage,
} from "agent-artifacts";
import { z } from "zod";

const regions = ["north-america", "europe", "apac"] as const;

export const revenueReportInputSchema = z.object({
  region: z.enum(regions).describe("The sales region to analyze."),
  minOrderValue: z
    .number()
    .default(0)
    .describe("Only include orders with revenue greater than or equal to this value."),
});

export type RevenueReportInput = z.infer<typeof revenueReportInputSchema>;

type Order = {
  id: string;
  customer: string;
  region: RevenueReportInput["region"];
  product: string;
  revenue: number;
  margin: number;
  closedAt: string;
};

export type OrdersDb = {
  queryRevenueReport: (
    input: RevenueReportInput,
    offset: number,
    limit: number,
  ) => Promise<ArtifactPage>;
};

const orders: Order[] = [
  {
    id: "ord_1001",
    customer: "Northwind Labs",
    region: "north-america",
    product: "Enterprise seats",
    revenue: 182_000,
    margin: 0.71,
    closedAt: "2026-05-03",
  },
  {
    id: "ord_1002",
    customer: "Boreal Freight",
    region: "north-america",
    product: "Usage overage",
    revenue: 48_500,
    margin: 0.64,
    closedAt: "2026-05-08",
  },
  {
    id: "ord_1003",
    customer: "Helio Retail",
    region: "europe",
    product: "Enterprise seats",
    revenue: 126_400,
    margin: 0.69,
    closedAt: "2026-05-10",
  },
  {
    id: "ord_1004",
    customer: "Kumo Robotics",
    region: "apac",
    product: "Premium support",
    revenue: 84_200,
    margin: 0.76,
    closedAt: "2026-05-12",
  },
  {
    id: "ord_1005",
    customer: "Atlas Health",
    region: "north-america",
    product: "Premium support",
    revenue: 73_250,
    margin: 0.78,
    closedAt: "2026-05-15",
  },
  {
    id: "ord_1006",
    customer: "Luma Energy",
    region: "europe",
    product: "Usage overage",
    revenue: 39_900,
    margin: 0.58,
    closedAt: "2026-05-16",
  },
  {
    id: "ord_1007",
    customer: "Pacific Bio",
    region: "apac",
    product: "Enterprise seats",
    revenue: 151_700,
    margin: 0.73,
    closedAt: "2026-05-18",
  },
  {
    id: "ord_1008",
    customer: "Mercury Bank",
    region: "north-america",
    product: "Enterprise seats",
    revenue: 211_300,
    margin: 0.74,
    closedAt: "2026-05-21",
  },
];

export const sampleOrdersDb: OrdersDb = {
  async queryRevenueReport(input, offset, limit) {
    const matching = orders
      .filter((order) => order.region === input.region)
      .filter((order) => order.revenue >= input.minOrderValue)
      .sort((a, b) => b.revenue - a.revenue);

    return {
      columns: ["id", "customer", "product", "revenue", "margin", "closedAt"],
      rows: matching.slice(offset, offset + limit).map((order) => ({
        id: order.id,
        customer: order.customer,
        product: order.product,
        revenue: order.revenue,
        margin: order.margin,
        closedAt: order.closedAt,
      })),
      totalRows: matching.length,
      offset,
      limit,
    };
  },
};

export const RevenueReport = defineArtifact("revenue-report", {
  schema: revenueReportInputSchema,
  describe: ({ region, minOrderValue }) =>
    `Revenue report for ${region} orders over $${minOrderValue.toLocaleString()}`,
  paginated: true,
  resolve: async (input, { offset, limit, db }) => {
    const ordersDb = (db as OrdersDb | undefined) ?? sampleOrdersDb;
    return ordersDb.queryRevenueReport(input, offset, limit);
  },
});

export const ExecutiveSummary = defineArtifact("executive-summary", {
  schema: z.object({
    title: z.string(),
    bullets: z.array(z.string()),
  }),
  describe: ({ title }) => `Executive summary: ${title}`,
  paginated: false,
  resolve: async (summary) => summary,
});

export function createArtifactsRuntime() {
  return new AgentArtifacts(createMemoryStore(), [RevenueReport, ExecutiveSummary]);
}

export async function createRevenueReportArtifact(
  turn: ReturnType<AgentArtifacts["turn"]>,
  input: RevenueReportInput,
) {
  const parsed = revenueReportInputSchema.parse(input);
  const snapshot = await RevenueReport.resolve(parsed, {
    offset: 0,
    limit: 5,
    db: sampleOrdersDb,
  });
  const { describe, ref } = await turn.create(RevenueReport, parsed, {
    snapshot,
    meta: {
      title: `Revenue report: ${parsed.region}`,
      rows: snapshot.totalRows,
    },
    describe: `${RevenueReport.describe(parsed)} (${snapshot.totalRows} matching orders)`,
  });

  return { describe, ref };
}

export async function logRunSummary(
  artifacts: AgentArtifacts,
  turn: ReturnType<AgentArtifacts["turn"]>,
  finalText: string,
) {
  turn.content.text(finalText);

  console.log("\nFinal answer:\n");
  console.log(finalText);

  console.log("\nStored message content:\n");
  console.log(turn.content.toString());

  console.log("\nArtifact refs:\n");
  console.log(JSON.stringify(turn.refs, null, 2));

  for (const ref of turn.refs) {
    const page = await artifacts.getPage(ref.id, 0, 5, { db: sampleOrdersDb });
    console.log(`\nResolved first page for ${ref.kind} (${ref.id}):\n`);
    console.table(page.rows);
  }
}
