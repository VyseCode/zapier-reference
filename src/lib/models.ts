import mongoose, { Schema } from "mongoose";

const ConnectorFieldSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    placeholder: { type: String, required: true },
    defaultValue: { type: String, required: true },
  },
  { _id: false },
);

const ConnectorSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    app: { type: String, required: true },
    category: { type: String, enum: ["trigger", "action"], required: true },
    event: { type: String, required: true },
    description: { type: String, required: true },
    icon: { type: String, required: true },
    color: { type: String, required: true },
    connected: { type: Boolean, default: false },
    fields: { type: [ConnectorFieldSchema], default: [] },
    fixture: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);

const StepSchema = new Schema(
  {
    id: { type: String, required: true },
    kind: { type: String, enum: ["trigger", "action", "filter", "path"], required: true },
    connectorKey: { type: String, default: "" },
    label: { type: String, required: true },
    config: { type: Schema.Types.Mixed, default: {} },
    enabled: { type: Boolean, default: true },
  },
  { _id: false },
);

const WorkflowSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 90 },
    description: { type: String, default: "", maxlength: 240 },
    status: { type: String, enum: ["active", "paused"], default: "active", index: true },
    triggerConnector: { type: String, required: true },
    steps: { type: [StepSchema], default: [] },
    folder: { type: String, default: "My Zaps" },
    runCount: { type: Number, default: 0 },
    lastRunAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const StepRunSchema = new Schema(
  {
    stepId: { type: String, required: true },
    stepLabel: { type: String, required: true },
    kind: { type: String, enum: ["trigger", "action", "filter", "path"], required: true },
    status: { type: String, enum: ["success", "failed", "skipped", "filtered"], required: true },
    input: { type: Schema.Types.Mixed, default: {} },
    output: { type: Schema.Types.Mixed, default: {} },
    detail: { type: String, default: "" },
    durationMs: { type: Number, default: 0 },
  },
  { _id: false },
);

const RunSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    workflowId: { type: String, required: true, index: true },
    workflowName: { type: String, required: true },
    status: { type: String, enum: ["success", "failed", "filtered"], required: true, index: true },
    startedAt: { type: Date, required: true, index: true },
    durationMs: { type: Number, required: true },
    tasksUsed: { type: Number, default: 0 },
    steps: { type: [StepRunSchema], default: [] },
  },
  { timestamps: true },
);

export const ConnectorModel = mongoose.models.Connector ?? mongoose.model("Connector", ConnectorSchema);
export const WorkflowModel = mongoose.models.Workflow ?? mongoose.model("Workflow", WorkflowSchema);
export const RunModel = mongoose.models.Run ?? mongoose.model("Run", RunSchema);
