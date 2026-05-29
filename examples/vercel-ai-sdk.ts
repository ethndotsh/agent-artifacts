import { openai } from "@ai-sdk/openai";
import { generateText, stepCountIs, tool } from "ai";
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
const turn = artifacts.turn(`vercel-ai-sdk-${Date.now()}`);

const result = await generateText({
  model: openai(process.env.OPENAI_MODEL ?? "gpt-4.1-mini"),
  tools: {
    createRevenueReport: tool({
      description:
        "Create a paginated revenue report artifact that can be listed, resolved later, or rendered in a UI.",
      inputSchema: revenueReportInputSchema,
      execute: async (input) => {
        const { describe } = await createRevenueReportArtifact(turn, input);
        return describe;
      },
    }),
  },
  stopWhen: stepCountIs(5),
  prompt:
    "Build a reusable Europe revenue report for orders over $25,000. Then tell me what the artifact contains and what you would inspect next.",
});

await logRunSummary(artifacts, turn, result.text);
