import { createSdkMcpServer, query, tool } from "@anthropic-ai/claude-agent-sdk";
import {
  createArtifactsRuntime,
  createRevenueReportArtifact,
  logRunSummary,
  revenueReportInputSchema,
} from "./lib.ts";
import { z } from "zod";

if (!process.env.ANTHROPIC_API_KEY) {
  throw new Error("Set ANTHROPIC_API_KEY before running this example.");
}

const artifacts = createArtifactsRuntime();
const turn = artifacts.turn(`claude-agent-sdk-${Date.now()}`);

const createRevenueReport = tool(
  "create_revenue_report",
  "Create a paginated revenue report artifact that can be resolved later instead of pasted into the transcript.",
  {
    region: z
      .enum(["north-america", "europe", "apac"])
      .describe("The sales region to analyze."),
    minOrderValue: z
      .number()
      .default(0)
      .describe("Only include orders with revenue greater than or equal to this value."),
  },
  async (args) => {
    const input = revenueReportInputSchema.parse(args);
    const { describe } = await createRevenueReportArtifact(turn, input);
    return {
      content: [{ type: "text", text: describe }],
    };
  },
  {
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
);

const artifactServer = createSdkMcpServer({
  name: "artifacts",
  version: "1.0.0",
  tools: [createRevenueReport],
});

let finalText = "";

for await (const message of query({
  prompt:
    "Create a reusable APAC revenue report artifact, then summarize the important customers without pasting the whole table.",
  options: {
    mcpServers: { artifacts: artifactServer },
    allowedTools: ["mcp__artifacts__create_revenue_report"],
    tools: [],
    systemPrompt:
      "You are a concise revenue analyst. Use the artifact tool when the user asks for reusable or detailed data.",
  },
})) {
  if (message.type === "result" && message.subtype === "success") {
    finalText = message.result;
  }
}

await logRunSummary(artifacts, turn, finalText);
