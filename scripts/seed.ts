import { config } from "dotenv";
import { connectDb } from "../src/lib/db";
import { ConnectorModel, RunModel, WorkflowModel } from "../src/lib/models";
import { CONNECTORS, SEEDED_WORKFLOWS } from "../src/lib/seed-data";
import { simulateWorkflow } from "../src/lib/simulator";
import type { WorkflowRecord } from "../src/lib/types";

config({ path: ".env.local" });

async function seed() {
  await connectDb();
  await Promise.all([
    ...CONNECTORS.map((connector) =>
      ConnectorModel.updateOne({ key: connector.key }, { $setOnInsert: connector }, { upsert: true }),
    ),
    ...SEEDED_WORKFLOWS.map((workflow) =>
      WorkflowModel.updateOne({ id: workflow.id }, { $setOnInsert: workflow }, { upsert: true }),
    ),
  ]);

  const workflows = SEEDED_WORKFLOWS as WorkflowRecord[];
  for (let index = 0; index < 18; index += 1) {
    const workflow = workflows[index % workflows.length];
    const timestamp = new Date(Date.UTC(2026, 11, 5, 15, 30 - index * 23));
    const result = simulateWorkflow(workflow, timestamp);
    result.id = `seed-run-${String(index + 1).padStart(2, "0")}`;
    if (index === 11) {
      result.status = "filtered";
      result.steps = result.steps.map((step) =>
        step.kind === "filter"
          ? { ...step, status: "filtered", detail: "Sample response did not meet this run's filter." }
          : step,
      );
    }
    await RunModel.updateOne({ id: result.id }, { $setOnInsert: result }, { upsert: true });
  }

  const [connectors, workflowsCount, runs] = await Promise.all([
    ConnectorModel.countDocuments(),
    WorkflowModel.countDocuments(),
    RunModel.countDocuments(),
  ]);
  console.log(`Seed complete: ${connectors} connectors, ${workflowsCount} workflows, ${runs} runs.`);
}

seed()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const mongoose = await import("mongoose");
    await mongoose.default.disconnect();
  });
