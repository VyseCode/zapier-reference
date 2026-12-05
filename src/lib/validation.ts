import { z } from "zod";

export const workflowStepSchema = z.object({
  id: z.string().min(1).max(80),
  kind: z.enum(["trigger", "action", "filter", "path"]),
  connectorKey: z.string().max(100).optional(),
  label: z.string().min(1).max(100),
  config: z.record(z.string(), z.union([z.string().max(500), z.boolean()])).default({}),
  enabled: z.boolean().default(true),
});

export const createWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(90),
  description: z.string().trim().max(240).default(""),
  status: z.enum(["active", "paused"]).default("active"),
  triggerConnector: z.string().min(1).max(100),
  steps: z.array(workflowStepSchema).min(1).max(12),
  folder: z.string().trim().min(1).max(60).default("My Zaps"),
});

export const updateWorkflowSchema = createWorkflowSchema.partial();
export const runWorkflowSchema = z.object({ workflowId: z.string().min(1).max(100) });
export const testStepSchema = z.object({
  workflowId: z.string().min(1).max(100),
  stepId: z.string().min(1).max(80),
});

export type CreateWorkflowInput = z.infer<typeof createWorkflowSchema>;
