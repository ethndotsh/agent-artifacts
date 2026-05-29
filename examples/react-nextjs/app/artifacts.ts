import type { ArtifactRef } from "agent-artifacts";
import {
  createArtifactsRuntime,
  createRevenueReportArtifact,
  sampleOrdersDb,
} from "../../lib";

export const artifacts = createArtifactsRuntime();

type DemoMessage = {
  content: string;
  refs: ArtifactRef[];
};

let demoMessage: DemoMessage | null = null;

export async function getDemoMessage(): Promise<DemoMessage> {
  if (demoMessage) return demoMessage;

  const turn = artifacts.turn("react-nextjs-demo");
  turn.content.text("The agent created a reusable revenue artifact for this thread.");
  await createRevenueReportArtifact(turn, {
    region: "north-america",
    minOrderValue: 50_000,
  });
  turn.content.text("The table below resolves the stored recipe through an API route.");

  demoMessage = {
    content: turn.content.toString(),
    refs: [...turn.refs],
  };

  return demoMessage;
}

export async function fetchArtifactPage(id: string, offset: number, limit: number) {
  return artifacts.getPage(id, offset, limit, { db: sampleOrdersDb });
}
