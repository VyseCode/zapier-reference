import assert from "node:assert/strict";
import test from "node:test";
import { SEEDED_WORKFLOWS } from "../src/lib/seed-data";
import { simulateSingleStep, simulateWorkflow } from "../src/lib/simulator";
import type { WorkflowRecord } from "../src/lib/types";

const fixtures = SEEDED_WORKFLOWS as WorkflowRecord[];

test("full workflow run uses deterministic fixtures and counts successful actions as tasks", () => {
  const workflow = structuredClone(fixtures[0]);
  const run = simulateWorkflow(workflow, new Date("2026-12-05T12:00:00.000Z"));

  assert.equal(run.status, "success");
  assert.equal(run.workflowId, workflow.id);
  assert.equal(run.tasksUsed, 2);
  assert.equal(run.steps[0]?.output.first_name, "Ada");
  assert.equal(run.steps[1]?.status, "success");
  assert.match(run.steps[3]?.detail ?? "", /No external service was contacted/);
});

test("filter mismatch stops downstream actions and records skipped steps", () => {
  const workflow = structuredClone(fixtures[0]);
  const filter = workflow.steps.find((step) => step.kind === "filter");
  assert.ok(filter);
  filter.config.value = "not in the fixture";

  const run = simulateWorkflow(workflow, new Date("2026-12-05T12:00:00.000Z"));
  assert.equal(run.status, "filtered");
  assert.equal(run.tasksUsed, 0);
  assert.equal(run.steps[1]?.status, "filtered");
  assert.equal(run.steps[2]?.status, "skipped");
});

test("path steps report the matching local branch before continuing", () => {
  const workflow = structuredClone(fixtures[1]);
  const run = simulateWorkflow(workflow, new Date("2026-12-05T12:00:00.000Z"));

  assert.equal(run.status, "success");
  assert.equal(run.steps[1]?.output.branch, "Path A");
  assert.equal(run.steps[2]?.status, "success");
});

test("unsupported action keys fail closed without outbound work", () => {
  const workflow = structuredClone(fixtures[0]);
  const action = workflow.steps.find((step) => step.kind === "action");
  assert.ok(action);
  action.connectorKey = "https://example.test/anything";

  const run = simulateWorkflow(workflow, new Date("2026-12-05T12:00:00.000Z"));
  assert.equal(run.status, "failed");
  assert.equal(run.steps[2]?.status, "failed");
  assert.match(run.steps[2]?.detail ?? "", /allow-list/);
});

test("individual trigger step test returns a fixture result without recording a run", () => {
  const workflow = structuredClone(fixtures[0]);
  const trigger = workflow.steps[0];
  assert.ok(trigger);

  const result = simulateSingleStep(workflow, trigger.id);
  assert.equal(result?.status, "success");
  assert.equal(result?.output.company, "Northstar Labs");
});
