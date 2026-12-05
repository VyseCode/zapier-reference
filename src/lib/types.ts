export type WorkflowStatus = "active" | "paused";
export type StepKind = "trigger" | "action" | "filter" | "path";
export type RunStatus = "success" | "failed" | "filtered";
export type ConnectorCategory = "trigger" | "action";

export interface StepConfig {
  [key: string]: string | boolean;
}

export interface WorkflowStep {
  id: string;
  kind: StepKind;
  connectorKey?: string;
  label: string;
  config: StepConfig;
  enabled: boolean;
}

export interface WorkflowRecord {
  _id?: string;
  id: string;
  name: string;
  description: string;
  status: WorkflowStatus;
  triggerConnector: string;
  steps: WorkflowStep[];
  folder: string;
  runCount: number;
  lastRunAt?: string | null;
  updatedAt?: string;
  createdAt?: string;
}

export interface ConnectorField {
  key: string;
  label: string;
  placeholder: string;
  defaultValue: string;
}

export interface ConnectorDefinition {
  key: string;
  app: string;
  category: ConnectorCategory;
  event: string;
  description: string;
  icon: string;
  color: string;
  connected: boolean;
  fields: ConnectorField[];
  fixture: Record<string, string>;
}

export interface StepRun {
  stepId: string;
  stepLabel: string;
  kind: StepKind;
  status: "success" | "failed" | "skipped" | "filtered";
  input: Record<string, string>;
  output: Record<string, string>;
  detail: string;
  durationMs: number;
}

export interface RunRecord {
  _id?: string;
  id: string;
  workflowId: string;
  workflowName: string;
  status: RunStatus;
  startedAt: string;
  durationMs: number;
  tasksUsed: number;
  steps: StepRun[];
}
