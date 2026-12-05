import { randomUUID } from "node:crypto";
import { CONNECTOR_BY_KEY } from "./connectors";
import type { ConnectorDefinition, RunRecord, StepRun, WorkflowRecord, WorkflowStep } from "./types";

type Bag = Record<string, string>;

function interpolate(value: string, data: Bag) {
  return value.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, key: string) => data[key] ?? "");
}

function isMatch(actual: string | undefined, operator: string, expected: string) {
  if (operator === "exists") return Boolean(actual);
  if (operator === "contains") return (actual ?? "").toLowerCase().includes(expected.toLowerCase());
  if (operator === "does_not_contain") return !(actual ?? "").toLowerCase().includes(expected.toLowerCase());
  return (actual ?? "").toLowerCase() === expected.toLowerCase();
}

function runStep(step: WorkflowStep, data: Bag, connectors: Map<string, ConnectorDefinition>): StepRun {
  const durationMs = 88 + ((step.id.length * 17) % 120);
  const base = {
    stepId: step.id,
    stepLabel: step.label,
    kind: step.kind,
    input: { ...data },
    durationMs,
  } satisfies Pick<StepRun, "stepId" | "stepLabel" | "kind" | "input" | "durationMs">;

  if (step.kind === "filter" || step.kind === "path") {
    const field = String(step.config.field ?? "company");
    const operator = String(step.config.operator ?? "exists");
    const expected = String(step.config.value ?? "");
    const matched = isMatch(data[field], operator, expected);
    if (step.kind === "filter") {
      return {
        ...base,
        status: matched ? "success" : "filtered",
        output: { field, operator, expected, actual: data[field] ?? "", matched: String(matched) },
        detail: matched ? `Continued because ${field} ${operator.replaceAll("_", " ")} the rule.` : `Stopped because ${field} did not match the filter.`,
      };
    }
    return {
      ...base,
      status: "success",
      output: { field, branch: matched ? "Path A" : "Path B", matched: String(matched) },
      detail: `Routed this sample down ${matched ? "Path A" : "Path B"}.`,
    };
  }

  const connector = step.connectorKey ? connectors.get(step.connectorKey) : undefined;
  if (!connector) {
    return { ...base, status: "failed", output: {}, detail: "This connector is not in the local allow-list." };
  }
  if (step.kind === "trigger") {
    return {
      ...base,
      status: "success",
      output: { ...connector.fixture },
      detail: `Loaded one deterministic ${connector.app} sample event.`,
    };
  }

  const payload: Bag = {};
  for (const field of connector.fields) {
    const configured = step.config[field.key];
    payload[field.key] = interpolate(typeof configured === "string" ? configured : field.defaultValue, data);
  }
  return {
    ...base,
    status: "success",
    output: { ...connector.fixture, ...payload },
    detail: `${connector.event} simulated with fixture data. No external service was contacted.`,
  };
}

export function simulateWorkflow(workflow: WorkflowRecord, startedAt = new Date()): RunRecord {
  const connectors = new Map(CONNECTOR_BY_KEY);
  const enabledSteps = workflow.steps.filter((step) => step.enabled);
  const results: StepRun[] = [];
  let context: Bag = {};
  let filtered = false;
  let activePath: string | null = null;

  for (const step of enabledSteps) {
    if (filtered) {
      results.push({
        stepId: step.id,
        stepLabel: step.label,
        kind: step.kind,
        status: "skipped",
        input: { ...context },
        output: {},
        detail: "Skipped because an earlier filter did not match.",
        durationMs: 0,
      });
      continue;
    }
    if (step.kind === "action") {
      const requiredPath = typeof step.config.branch === "string" ? step.config.branch : "";
      if (requiredPath && requiredPath !== activePath) {
        results.push({
          stepId: step.id,
          stepLabel: step.label,
          kind: step.kind,
          status: "skipped",
          input: { ...context },
          output: {},
          detail: `Skipped because this action is assigned to ${requiredPath}; the current run is on ${activePath ?? "no path"}.`,
          durationMs: 0,
        });
        continue;
      }
    }
    const result = runStep(step, context, connectors);
    results.push(result);
    if (step.kind === "trigger" && result.status === "success") context = { ...result.output };
    else if (step.kind === "action" && result.status === "success") context = { ...context, ...result.output };
    else if (step.kind === "filter" && result.status === "filtered") filtered = true;
    else if (step.kind === "path" && result.status === "success") activePath = String(result.output.branch ?? "");
  }

  const failed = results.some((step) => step.status === "failed");
  const status = failed ? "failed" : filtered ? "filtered" : "success";
  return {
    id: randomUUID(),
    workflowId: workflow.id,
    workflowName: workflow.name,
    status,
    startedAt: startedAt.toISOString(),
    durationMs: results.reduce((sum, step) => sum + step.durationMs, 0),
    tasksUsed: results.filter((step) => step.kind === "action" && step.status === "success").length,
    steps: results,
  };
}

export function simulateSingleStep(workflow: WorkflowRecord, stepId: string): StepRun | null {
  const step = workflow.steps.find((candidate) => candidate.id === stepId);
  if (!step) return null;
  const trigger = workflow.steps.find((candidate) => candidate.kind === "trigger");
  const connector = trigger?.connectorKey ? CONNECTOR_BY_KEY.get(trigger.connectorKey) : undefined;
  const context = connector ? { ...connector.fixture } : {};
  return runStep(step, context, new Map(CONNECTOR_BY_KEY));
}
