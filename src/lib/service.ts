import { randomUUID } from "node:crypto";
import { CONNECTORS, CONNECTOR_BY_KEY } from "./connectors";
import { connectDb } from "./db";
import { ConnectorModel, RunModel, WorkflowModel } from "./models";
import { simulateSingleStep, simulateWorkflow } from "./simulator";
import { createWorkflowSchema, updateWorkflowSchema } from "./validation";
import type { ConnectorDefinition, RunRecord, WorkflowRecord, WorkflowStep } from "./types";

type SearchFilters = { q?: string; status?: string; folder?: string };

function iso(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : undefined;
}

function mapWorkflow(value: unknown): WorkflowRecord {
  const row = value as Record<string, unknown>;
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ""),
    status: row.status === "paused" ? "paused" : "active",
    triggerConnector: String(row.triggerConnector),
    steps: (row.steps ?? []) as WorkflowStep[],
    folder: String(row.folder ?? "My Zaps"),
    runCount: Number(row.runCount ?? 0),
    lastRunAt: iso(row.lastRunAt) ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    _id: row._id ? String(row._id) : undefined,
  };
}

function mapRun(value: unknown): RunRecord {
  const row = value as Record<string, unknown>;
  return {
    id: String(row.id),
    workflowId: String(row.workflowId),
    workflowName: String(row.workflowName),
    status: row.status as RunRecord["status"],
    startedAt: iso(row.startedAt) ?? new Date(0).toISOString(),
    durationMs: Number(row.durationMs ?? 0),
    tasksUsed: Number(row.tasksUsed ?? 0),
    steps: (row.steps ?? []) as RunRecord["steps"],
    _id: row._id ? String(row._id) : undefined,
  };
}

function checkAllowed(workflow: Pick<WorkflowRecord, "triggerConnector" | "steps">) {
  const trigger = CONNECTOR_BY_KEY.get(workflow.triggerConnector);
  if (!trigger || trigger.category !== "trigger") {
    throw new Error("Choose a trigger from the local connector catalog.");
  }
  const triggers = workflow.steps.filter((step) => step.kind === "trigger");
  if (triggers.length !== 1 || triggers[0]?.connectorKey !== workflow.triggerConnector) {
    throw new Error("A workflow must start with its selected trigger.");
  }
  const ids = workflow.steps.map((step) => step.id);
  if (new Set(ids).size !== ids.length) throw new Error("Workflow step IDs must be unique.");
  for (const [index, step] of workflow.steps.entries()) {
    if (step.kind === "action") {
      const connector = step.connectorKey ? CONNECTOR_BY_KEY.get(step.connectorKey) : undefined;
      if (!connector || connector.category !== "action") throw new Error("Choose an action from the local connector catalog.");
      const branch = typeof step.config.branch === "string" ? step.config.branch : "";
      if (branch && !workflow.steps.slice(0, index).some((candidate) => candidate.kind === "path")) {
        throw new Error("Branch actions need a preceding Paths step.");
      }
    }
    if ((step.kind === "filter" || step.kind === "path") && step.connectorKey) {
      throw new Error("Filters and paths do not call connector apps.");
    }
  }
}

function safeWorkflowPayload(input: unknown) {
  const parsed = createWorkflowSchema.parse(input);
  checkAllowed(parsed as Pick<WorkflowRecord, "triggerConnector" | "steps">);
  return parsed;
}

export async function listWorkflows(filters: SearchFilters = {}) {
  await connectDb();
  const rows = await WorkflowModel.find({}).sort({ updatedAt: -1 }).lean();
  const query = filters.q?.trim().toLowerCase();
  return rows.map(mapWorkflow).filter((workflow) => {
    if (filters.status && filters.status !== "all" && workflow.status !== filters.status) return false;
    if (filters.folder && filters.folder !== "all" && workflow.folder !== filters.folder) return false;
    if (!query) return true;
    const trigger = CONNECTOR_BY_KEY.get(workflow.triggerConnector)?.app ?? "";
    return `${workflow.name} ${workflow.description} ${workflow.folder} ${trigger}`.toLowerCase().includes(query);
  });
}

export async function getWorkflow(id: string) {
  await connectDb();
  const row = await WorkflowModel.findOne({ id }).lean();
  return row ? mapWorkflow(row) : null;
}

export async function getConnectors(): Promise<ConnectorDefinition[]> {
  await connectDb();
  await Promise.all(
    CONNECTORS.map((connector) =>
      ConnectorModel.updateOne({ key: connector.key }, { $setOnInsert: connector }, { upsert: true }),
    ),
  );
  const rows = await ConnectorModel.find({ key: { $in: CONNECTORS.map((item) => item.key) } }).lean();
  const byKey = new Map(rows.map((row) => [row.key, row]));
  return CONNECTORS.map((connector) => {
    const stored = byKey.get(connector.key);
    if (!stored) return connector;
    return {
      ...connector,
      ...stored,
      key: connector.key,
      connected: typeof stored.connected === "boolean" ? stored.connected : connector.connected,
    } as ConnectorDefinition;
  });
}

export async function setConnectorConnection(key: string, connected: boolean) {
  await connectDb();
  const definition = CONNECTOR_BY_KEY.get(key);
  if (!definition) throw new Error("Choose an app from the local connector catalog.");
  await getConnectors();
  await ConnectorModel.updateMany({ app: definition.app }, { $set: { connected } });
  return getConnectors();
}

export async function createWorkflow(input: unknown) {
  await connectDb();
  const payload = safeWorkflowPayload(input);
  const id = `zap-${randomUUID()}`;
  const row = await WorkflowModel.create({ ...payload, id, runCount: 0, lastRunAt: null });
  return mapWorkflow(row.toObject());
}

export async function updateWorkflow(id: string, input: unknown) {
  await connectDb();
  const current = await getWorkflow(id);
  if (!current) return null;
  const patch = updateWorkflowSchema.parse(input);
  const payload = safeWorkflowPayload({ ...current, ...patch });
  const updated = await WorkflowModel.findOneAndUpdate(
    { id },
    { $set: payload },
    { new: true, runValidators: true },
  ).lean();
  return updated ? mapWorkflow(updated) : null;
}

export async function duplicateWorkflow(id: string) {
  const current = await getWorkflow(id);
  if (!current) return null;
  const duplicate = {
    name: `${current.name} copy`.slice(0, 90),
    description: current.description,
    status: "active" as const,
    triggerConnector: current.triggerConnector,
    folder: current.folder,
    steps: current.steps.map((step) => ({ ...step, id: randomUUID() })),
  };
  return createWorkflow(duplicate);
}

export async function toggleWorkflow(id: string) {
  const current = await getWorkflow(id);
  if (!current) return null;
  return updateWorkflow(id, { status: current.status === "active" ? "paused" : "active" });
}

export async function listRuns(filters: { workflowId?: string; status?: string } = {}) {
  await connectDb();
  const query: Record<string, unknown> = {};
  if (filters.workflowId) query.workflowId = filters.workflowId;
  if (filters.status && filters.status !== "all") query.status = filters.status;
  const rows = await RunModel.find(query).sort({ startedAt: -1 }).limit(100).lean();
  return rows.map(mapRun);
}

export async function getRun(id: string) {
  await connectDb();
  const row = await RunModel.findOne({ id }).lean();
  return row ? mapRun(row) : null;
}

export async function recordWorkflowRun(id: string) {
  await connectDb();
  const workflow = await getWorkflow(id);
  if (!workflow) return null;
  const result = simulateWorkflow(workflow);
  await RunModel.create(result);
  await WorkflowModel.updateOne(
    { id },
    { $inc: { runCount: 1 }, $set: { lastRunAt: new Date(result.startedAt) } },
  );
  return result;
}

export async function testWorkflowStep(workflowId: string, stepId: string) {
  const workflow = await getWorkflow(workflowId);
  if (!workflow) return null;
  const result = simulateSingleStep(workflow, stepId);
  if (!result) return null;
  return result;
}
