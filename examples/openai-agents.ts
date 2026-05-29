import { Agent, run, tool } from "@openai/agents";
import {
  createArtifactsRuntime,
  createRevenueReportArtifact,
  logRunSummary,
  revenueReportInputSchema,
} from "./lib.ts";

if (!process.env.OPENAI_API_KEY) {
  throw new Error("Set OPENAI_API_KEY before running this example.");
}

const artifacts = createArtifactsRuntime();
const turn = artifacts.turn(`openai-agents-${Date.now()}`);

const createRevenueReport = tool({
  name: "create_revenue_report",
  description:
    "Create a paginated revenue report artifact. Use this when the user asks for detailed rows, tables, drill-downs, or reusable analysis.",
  parameters: revenueReportInputSchema,
  execute: async (input) => {
    const { describe } = await createRevenueReportArtifact(turn, input);
    return describe;
  },
});

const agent = new Agent({
  name: "Revenue analyst",
  model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
  instructions:
    "You are a concise revenue analyst. If detailed order data would help, call the report tool and then summarize the top takeaways.",
  tools: [createRevenueReport],
});

const result = await run(
  agent,
  "Analyze North America revenue over $50,000. Create a reusable report artifact and summarize the top customers.",
);

await logRunSummary(artifacts, turn, String(result.finalOutput ?? ""));
