import assert from "node:assert/strict";
import test from "node:test";
import { createWorkflowSchema, runWorkflowSchema, testStepSchema } from "../src/lib/validation";

test("workflow validator applies safe defaults and limits step configuration", () => {
  const workflow = createWorkflowSchema.parse({
    name: "Sample Zap",
    triggerConnector: "typeform.new_response",
    steps: [
      { id: "trigger", kind: "trigger", connectorKey: "typeform.new_response", label: "New response" },
    ],
  });

  assert.equal(workflow.status, "active");
  assert.equal(workflow.folder, "My Zaps");
  assert.deepEqual(workflow.steps[0]?.config, {});
});

test("workflow validator rejects empty names, missing steps, and oversized payload fields", () => {
  assert.throws(() => createWorkflowSchema.parse({
    name: " ",
    triggerConnector: "typeform.new_response",
    steps: [],
  }));
  assert.throws(() => createWorkflowSchema.parse({
    name: "Sample Zap",
    triggerConnector: "typeform.new_response",
    steps: [{ id: "s1", kind: "trigger", label: "Start", config: { value: "x".repeat(501) } }],
  }));
});

test("run and individual-step requests require bounded identifiers", () => {
  assert.deepEqual(runWorkflowSchema.parse({ workflowId: "zap-123" }), { workflowId: "zap-123" });
  assert.deepEqual(testStepSchema.parse({ workflowId: "zap-123", stepId: "step-1" }), { workflowId: "zap-123", stepId: "step-1" });
  assert.throws(() => runWorkflowSchema.parse({ workflowId: "" }));
  assert.throws(() => testStepSchema.parse({ workflowId: "zap-123", stepId: "" }));
});
