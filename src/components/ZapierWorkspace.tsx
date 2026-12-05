"use client";

import {
  Activity,
  AlertCircle,
  AppWindow,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  Filter,
  History,
  LayoutDashboard,
  LoaderCircle,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { ConnectorDefinition, RunRecord, StepKind, StepRun, WorkflowRecord, WorkflowStep } from "@/lib/types";

type View = "overview" | "zaps" | "history" | "apps";
type StatusFilter = "all" | "active" | "paused";
type ToastState = { message: string; error?: boolean } | null;
type EditorState = WorkflowRecord;

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "The request could not be completed.");
  return payload;
}

function configFor(connector?: ConnectorDefinition) {
  return Object.fromEntries((connector?.fields ?? []).map((field) => [field.key, field.defaultValue]));
}

function stepLabel(connector: ConnectorDefinition) {
  return `${connector.event} in ${connector.app}`;
}

function makeStepId() {
  return `step-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`;
}

function createDraft(connectors: ConnectorDefinition[]): WorkflowRecord {
  const trigger = connectors.find((connector) => connector.category === "trigger");
  const action = connectors.find((connector) => connector.category === "action");
  if (!trigger || !action) throw new Error("The connector catalog is empty.");
  return {
    id: "draft",
    name: "Untitled Zap",
    description: "",
    status: "active",
    triggerConnector: trigger.key,
    folder: "My Zaps",
    runCount: 0,
    lastRunAt: null,
    steps: [
      { id: makeStepId(), kind: "trigger", connectorKey: trigger.key, label: stepLabel(trigger), config: configFor(trigger), enabled: true },
      { id: makeStepId(), kind: "action", connectorKey: action.key, label: stepLabel(action), config: configFor(action), enabled: true },
    ],
  };
}

function StatusBadge({ status }: { status: string }) {
  const label = status === "success" ? "Success" : status === "failed" ? "Failed" : status === "filtered" ? "Filtered" : status;
  return <span className={`status-pill ${status}`}><i className="status-dot" />{label}</span>;
}

function AppIcon({ connector, small = false }: { connector?: ConnectorDefinition; small?: boolean }) {
  const color = connector?.color ?? "#767b80";
  return <span className={`app-icon${small ? " small" : ""}`} style={{ backgroundColor: color }}>{connector?.icon ?? "?"}</span>;
}

function AppPair({ workflow, connectors }: { workflow: WorkflowRecord; connectors: ConnectorDefinition[] }) {
  const keys = [workflow.triggerConnector, ...workflow.steps.filter((step) => step.kind === "action").map((step) => step.connectorKey ?? "")]
    .filter((key, index, list) => Boolean(key) && list.indexOf(key) === index)
    .slice(0, 3);
  return <div className="app-pair">{keys.map((key) => <AppIcon key={key} connector={connectors.find((connector) => connector.key === key)} small />)}</div>;
}

function WorkflowTable({
  workflows,
  connectors,
  onEdit,
  onToggle,
  onDuplicate,
  onRun,
}: {
  workflows: WorkflowRecord[];
  connectors: ConnectorDefinition[];
  onEdit: (workflow: WorkflowRecord) => void;
  onToggle: (workflow: WorkflowRecord) => void;
  onDuplicate: (workflow: WorkflowRecord) => void;
  onRun: (workflow: WorkflowRecord) => void;
}) {
  if (!workflows.length) {
    return <div className="empty-state"><div className="empty-state-icon"><Workflow size={19} /></div><strong>No Zaps match those filters</strong><p>Try a different search, or create a Zap to automate your next task.</p></div>;
  }
  return (
    <div className="table-wrap">
      <table className="workflow-table">
        <thead><tr><th>Zap</th><th>Status</th><th>Apps</th><th>Total runs</th><th>Last modified</th><th aria-label="Actions" /></tr></thead>
        <tbody>
          {workflows.map((workflow) => (
            <tr key={workflow.id}>
              <td>
                <div className="workflow-name-cell">
                  <AppPair workflow={workflow} connectors={connectors} />
                  <div><button className="text-button" onClick={() => onEdit(workflow)}><strong>{workflow.name}</strong></button><span>{workflow.folder} · {workflow.steps.length} steps</span></div>
                </div>
              </td>
              <td><StatusBadge status={workflow.status} /></td>
              <td><span className="app-count">{new Set([workflow.triggerConnector, ...workflow.steps.map((step) => step.connectorKey).filter(Boolean)]).size} apps</span></td>
              <td>{workflow.runCount.toLocaleString()}</td>
              <td>{workflow.updatedAt ? new Date(workflow.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Just now"}</td>
              <td><div className="row-actions">
                <button className="table-action" title="Test this Zap" onClick={() => onRun(workflow)}><Play size={14} /></button>
                <button className="table-action" title={workflow.status === "active" ? "Pause Zap" : "Turn on Zap"} onClick={() => onToggle(workflow)}>{workflow.status === "active" ? <Pause size={14} /> : <Play size={14} />}</button>
                <button className="table-action" title="Duplicate Zap" onClick={() => onDuplicate(workflow)}><Copy size={14} /></button>
              </div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AddStepControl({ onAdd }: { onAdd: (kind: StepKind) => void }) {
  return <div className="add-step-wrap"><span className="add-step-line" /><button className="add-step-button" onClick={() => onAdd("action")}><Plus size={12} /> Action</button><button className="add-step-button" onClick={() => onAdd("filter")}><Filter size={11} /> Filter</button><button className="add-step-button" onClick={() => onAdd("path")}><Workflow size={11} /> Paths</button><span className="add-step-line" /></div>;
}

function StepCard({
  step,
  index,
  connectors,
  workflowId,
  pathAvailable,
  onChange,
  onConnectorChange,
  onRemove,
  onMove,
  onTest,
  testBusy,
  testResult,
}: {
  step: WorkflowStep;
  index: number;
  connectors: ConnectorDefinition[];
  workflowId: string;
  pathAvailable: boolean;
  onChange: (patch: Partial<WorkflowStep>) => void;
  onConnectorChange: (key: string) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
  onTest: () => void;
  testBusy: boolean;
  testResult?: StepRun;
}) {
  const currentConnector = connectors.find((connector) => connector.key === step.connectorKey);
  const availableConnectors = connectors.filter((connector) => connector.category === (step.kind === "trigger" ? "trigger" : "action"));
  const title = step.kind === "trigger" ? "Trigger" : step.kind === "action" ? "Action" : step.kind === "filter" ? "Filter" : "Paths";

  return (
    <article className={`step-card${step.kind === "trigger" ? " trigger-card" : ""}`}>
      <div className="step-card-head">
        <span className="step-number">{index + 1}</span>
        {currentConnector ? <AppIcon connector={currentConnector} /> : <span className="step-head-icon">{step.kind === "filter" ? <Filter size={15} /> : <Workflow size={15} />}</span>}
        <div className="step-head-copy"><strong>{step.label}</strong><span>{title}{currentConnector ? ` · ${currentConnector.app}` : " · local rule"}</span></div>
        <div className="step-head-actions">
          {step.kind !== "trigger" && <><button className="table-action" aria-label="Move step up" onClick={() => onMove(-1)}><ArrowUp size={13} /></button><button className="table-action" aria-label="Move step down" onClick={() => onMove(1)}><ArrowDown size={13} /></button><button className="table-action" aria-label="Remove step" onClick={onRemove}><X size={14} /></button></>}
        </div>
      </div>
      <div className="step-card-body">
        {(step.kind === "trigger" || step.kind === "action") && <>
          <div className="builder-field"><label>{step.kind === "trigger" ? "App and event" : "Choose an action"}</label>
            <div className="connector-select"><AppIcon connector={currentConnector} small /><select className="field-select" value={step.connectorKey ?? ""} onChange={(event) => onConnectorChange(event.target.value)} aria-label={`${title} connector`}>
              {availableConnectors.map((connector) => <option key={connector.key} value={connector.key}>{connector.app} — {connector.event}</option>)}
            </select></div>
          </div>
          <p className="connector-event">{currentConnector?.description ?? "Choose a connector from the local catalog."} {currentConnector?.connected ? "Mock connection ready." : "This app is not connected yet."}</p>
          {currentConnector && <div className="step-connector-fields">{currentConnector.fields.map((field) => {
            const value = step.config[field.key];
            return <div className="builder-field" key={field.key}><label>{field.label}</label><input className="field-input" value={typeof value === "string" ? value : field.defaultValue} placeholder={field.placeholder} onChange={(event) => onChange({ config: { ...step.config, [field.key]: event.target.value } })} />{field.defaultValue.includes("{{") && <span className="token-note">Use fixture values like {"{{first_name}}"} or {"{{company}}"}</span>}</div>;
          })}</div>}
          {step.kind === "action" && pathAvailable && <div className="builder-field"><label>Run on path</label><select className="field-select" value={String(step.config.branch ?? "")} onChange={(event) => onChange({ config: { ...step.config, branch: event.target.value } })}><option value="">Any path</option><option value="Path A">Path A</option><option value="Path B">Path B</option></select></div>}
        </>}
        {(step.kind === "filter" || step.kind === "path") && <div className="builder-fields-inline">
          <div className="builder-field"><label>Field to check</label><select className="field-select" value={String(step.config.field ?? "company")} onChange={(event) => onChange({ config: { ...step.config, field: event.target.value } })}>{["company", "email", "first_name", "response", "lifecycle", "day"].map((field) => <option value={field} key={field}>{field.replace("_", " ")}</option>)}</select></div>
          <div className="builder-field"><label>Condition</label><select className="field-select" value={String(step.config.operator ?? "exists")} onChange={(event) => onChange({ config: { ...step.config, operator: event.target.value } })}><option value="exists">Exists</option><option value="equals">Exactly matches</option><option value="contains">Contains</option><option value="does_not_contain">Does not contain</option></select></div>
          {step.config.operator !== "exists" && <div className="builder-field"><label>Value</label><input className="field-input" value={String(step.config.value ?? "")} placeholder="Enter a sample value" onChange={(event) => onChange({ config: { ...step.config, value: event.target.value } })} /></div>}
        </div>}
        {testResult && <div className={`inline-test-result ${testResult.status === "success" ? "passed" : "not-passed"}`}><span>{testResult.status === "success" ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}{testResult.status === "success" ? "Test passed" : testResult.status === "filtered" ? "Filter did not match" : "Test failed"}</span><small>{testResult.detail}</small></div>}
        <div className="step-bottom-line"><span>{workflowId === "draft" ? "Save this Zap to test with a fixture" : "Test with deterministic sample data"}</span><button className="text-button" disabled={workflowId === "draft" || testBusy} onClick={onTest}>{testBusy ? <LoaderCircle className="spinner" size={13} /> : <Play size={12} />} Test step</button></div>
      </div>
    </article>
  );
}

function WorkflowEditor({
  workflow,
  connectors,
  saving,
  testBusyId,
  testResults,
  onUpdate,
  onSave,
  onRun,
  onClose,
  onTest,
}: {
  workflow: EditorState;
  connectors: ConnectorDefinition[];
  saving: boolean;
  testBusyId: string | null;
  testResults: Record<string, StepRun>;
  onUpdate: (patch: Partial<WorkflowRecord>) => void;
  onSave: () => void;
  onRun: () => void;
  onClose: () => void;
  onTest: (stepId: string) => void;
}) {
  const updateStep = (stepId: string, patch: Partial<WorkflowStep>) => onUpdate({
    steps: workflow.steps.map((step) => step.id === stepId ? { ...step, ...patch } : step),
  });

  const changeConnector = (step: WorkflowStep, key: string) => {
    const connector = connectors.find((candidate) => candidate.key === key);
    if (!connector) return;
    updateStep(step.id, { connectorKey: key, label: stepLabel(connector), config: configFor(connector) });
    if (step.kind === "trigger") onUpdate({ triggerConnector: key });
  };

  const addStep = (kind: StepKind) => {
    const connector = kind === "action" ? connectors.find((candidate) => candidate.category === "action") : undefined;
    const newStep: WorkflowStep = {
      id: makeStepId(),
      kind,
      connectorKey: connector?.key,
      label: connector ? stepLabel(connector) : kind === "filter" ? "Filter by condition" : "Route with Paths",
      config: connector ? configFor(connector) : { field: "company", operator: kind === "filter" ? "contains" : "equals", value: kind === "filter" ? "Northstar" : "Northstar" },
      enabled: true,
    };
    onUpdate({ steps: [...workflow.steps, newStep] });
  };

  const reorder = (stepId: string, direction: -1 | 1) => {
    const steps = [...workflow.steps];
    const index = steps.findIndex((step) => step.id === stepId);
    const next = index + direction;
    if (index < 1 || next < 1 || next >= steps.length) return;
    [steps[index], steps[next]] = [steps[next], steps[index]];
    onUpdate({ steps });
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="builder-modal" role="dialog" aria-modal="true" aria-labelledby="builder-title">
        <header className="builder-header">
          <div className="builder-title"><span className="brand-mark"><Zap size={16} fill="white" /></span><div><h2 id="builder-title">{workflow.id === "draft" ? "Create a Zap" : "Edit Zap"}</h2><span>Workflow builder · local simulation</span></div></div>
          <div className="builder-header-actions"><button className="outline-button button-small" onClick={onRun} disabled={saving}><Play size={13} /> Test run</button><button className="modal-close" aria-label="Close builder" onClick={onClose}><X size={18} /></button></div>
        </header>
        <div className="builder-body">
          <div className="builder-canvas">
            <div className="builder-intro"><h3>Build your Zap</h3><p>Choose a trigger, then add steps. Each run uses local sample data only.</p></div>
            <div className="builder-fields-inline">
              <div className="builder-field"><label htmlFor="zap-name">Zap name</label><input id="zap-name" className="field-input" maxLength={90} value={workflow.name} onChange={(event) => onUpdate({ name: event.target.value })} /></div>
              <div className="builder-field"><label htmlFor="zap-folder">Folder</label><select id="zap-folder" className="field-select" value={workflow.folder} onChange={(event) => onUpdate({ folder: event.target.value })}>{["My Zaps", "Marketing", "Sales", "Onboarding", "Operations"].map((folder) => <option key={folder}>{folder}</option>)}</select></div>
            </div>
            <div className="builder-field"><label htmlFor="zap-description">What does this Zap do?</label><input id="zap-description" className="field-input" value={workflow.description} maxLength={240} placeholder="Add a short description" onChange={(event) => onUpdate({ description: event.target.value })} /></div>
            <div className="timeline">
              {workflow.steps.map((step, index) => <div className="timeline-item" key={step.id}>
                <StepCard step={step} index={index} connectors={connectors} workflowId={workflow.id} pathAvailable={workflow.steps.slice(0, index).some((candidate) => candidate.kind === "path")} onChange={(patch) => updateStep(step.id, patch)} onConnectorChange={(key) => changeConnector(step, key)} onRemove={() => onUpdate({ steps: workflow.steps.filter((candidate) => candidate.id !== step.id) })} onMove={(direction) => reorder(step.id, direction)} onTest={() => onTest(step.id)} testBusy={testBusyId === step.id} testResult={testResults[step.id]} />
                {index < workflow.steps.length - 1 && <span className="step-link" />}
                {index === workflow.steps.length - 1 && <AddStepControl onAdd={addStep} />}
              </div>)}
              {workflow.steps.length === 0 && <div className="empty-state"><strong>Add a trigger to get started</strong><p>A Zap starts with one trigger event.</p></div>}
            </div>
          </div>
          <aside className="builder-sidepanel">
            <h3 className="sidepanel-title">Zap details</h3>
            <div className="sidepanel-card"><h4><Workflow size={14} /> Workflow status</h4><p>{workflow.status === "active" ? "This Zap is on and ready to run." : "This Zap is paused. You can still test it locally."}</p><div style={{ marginTop: 10 }}><StatusBadge status={workflow.status} /></div></div>
            <div className="sidepanel-card"><h4><Activity size={14} /> Recent activity</h4><p>{workflow.runCount.toLocaleString()} sample runs have completed. Last updated {workflow.updatedAt ? new Date(workflow.updatedAt).toLocaleDateString() : "just now"}.</p></div>
            <div className="sidepanel-card sidepanel-warn"><h4><ShieldCheck size={14} /> Safe demo mode</h4><p>Connectors use fixed fixtures. No emails, messages, credentials, webhooks, or outbound requests are sent.</p></div>
            <div className="sidepanel-card"><h4><Sparkles size={14} /> Tip</h4><p>Use a Filter to stop a run when sample data does not meet a condition, or Paths to log a local branch decision.</p></div>
          </aside>
        </div>
        <footer className="builder-footer"><span className="builder-footer-note">Changes are saved to your local MongoDB.</span><div className="builder-footer-actions"><button className="secondary-button button-small" onClick={onClose}>Cancel</button><button className="primary-button button-small" onClick={onSave} disabled={saving || !workflow.name.trim()}>{saving ? <LoaderCircle className="spinner" size={13} /> : <Check size={14} />} Save Zap</button></div></footer>
      </section>
    </div>
  );
}

function RunLogModal({ run, onClose }: { run: RunRecord; onClose: () => void }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="log-modal" role="dialog" aria-modal="true" aria-labelledby="run-log-title">
      <header className="log-header"><div><h2 id="run-log-title">{run.workflowName}</h2><p>{new Date(run.startedAt).toLocaleString()} · {run.durationMs} ms · {run.tasksUsed} tasks</p></div><div style={{ display: "flex", alignItems: "center", gap: 10 }}><StatusBadge status={run.status} /><button className="modal-close" aria-label="Close run log" onClick={onClose}><X size={18} /></button></div></header>
      <div style={{ padding: "8px 0 16px" }}>{run.steps.map((step, index) => <article className="log-step" key={`${step.stepId}-${index}`}>
        <div className="log-step-header"><span className="step-number">{index + 1}</span><strong>{step.stepLabel}</strong><StatusBadge status={step.status} /></div>
        <div className="log-step-body"><div><h4>Input</h4><pre className="log-json">{JSON.stringify(step.input, null, 2)}</pre></div><div><h4>Output</h4><pre className="log-json">{JSON.stringify(step.output, null, 2)}</pre><p className="log-detail">{step.detail}</p></div></div>
      </article>)}</div>
    </section>
  </div>;
}

export default function ZapierWorkspace() {
  const [view, setView] = useState<View>("overview");
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [connectors, setConnectors] = useState<ConnectorDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [testBusyId, setTestBusyId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, StepRun>>({});
  const [selectedRun, setSelectedRun] = useState<RunRecord | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [runFilter, setRunFilter] = useState("all");
  const [usageRange, setUsageRange] = useState("30");

  const loadData = useCallback(async () => {
    setLoadError("");
    try {
      const [workflowData, runData, connectorData] = await Promise.all([
        requestJson<{ workflows: WorkflowRecord[] }>("/api/workflows"),
        requestJson<{ runs: RunRecord[] }>("/api/runs"),
        requestJson<{ connectors: ConnectorDefinition[] }>("/api/connectors"),
      ]);
      setWorkflows(workflowData.workflows);
      setRuns(runData.runs);
      setConnectors(connectorData.connectors);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "The dashboard could not load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadData(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const connectedApps = useMemo(() => new Map(connectors.map((connector) => [connector.app, connector.connected])), [connectors]);
  const uniqueConnected = [...connectedApps.values()].filter(Boolean).length;
  const filteredWorkflows = workflows.filter((workflow) => {
    const query = search.trim().toLowerCase();
    const matchesText = !query || `${workflow.name} ${workflow.description} ${workflow.folder} ${workflow.triggerConnector}`.toLowerCase().includes(query);
    return matchesText && (statusFilter === "all" || workflow.status === statusFilter);
  });
  const visibleWorkflows = view === "overview" ? filteredWorkflows.slice(0, 5) : filteredWorkflows;
  const referenceTime = runs.reduce((latest, run) => Math.max(latest, Date.parse(run.startedAt)), Date.parse("2026-12-05T23:59:59.999Z"));
  const referenceDate = new Date(referenceTime);
  const rangeStart = usageRange === "31"
    ? Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), 1)
    : referenceTime - Number(usageRange) * 24 * 60 * 60 * 1000;
  const rangeRuns = runs.filter((run) => new Date(run.startedAt).getTime() >= rangeStart);
  const taskUsage = rangeRuns.reduce((sum, run) => sum + run.tasksUsed, 0);
  const successCount = runs.filter((run) => run.status === "success").length;
  const successRate = runs.length ? Math.round((successCount / runs.length) * 100) : 0;
  const activeCount = workflows.filter((workflow) => workflow.status === "active").length;
  const pageTitle = view === "overview" ? "Overview" : view === "zaps" ? "Zaps" : view === "history" ? "Task history" : "App connections";

  const notifyError = (error: unknown) => setToast({ message: error instanceof Error ? error.message : "Something went wrong.", error: true });

  const openNewZap = () => {
    if (!connectors.length) {
      setToast({ message: "The connector catalog is still loading.", error: true });
      return;
    }
    setTestResults({});
    setEditor(createDraft(connectors));
  };

  const saveEditor = async () => {
    if (!editor) return null;
    setSaving(true);
    try {
      const { id, _id, createdAt, updatedAt, lastRunAt, runCount, ...payload } = editor;
      void _id; void createdAt; void updatedAt; void lastRunAt; void runCount;
      const result = id === "draft"
        ? await requestJson<{ workflow: WorkflowRecord }>("/api/workflows", { method: "POST", body: JSON.stringify(payload) })
        : await requestJson<{ workflow: WorkflowRecord }>(`/api/workflows/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
      setEditor(result.workflow);
      setWorkflows((current) => [result.workflow, ...current.filter((workflow) => workflow.id !== result.workflow.id)]);
      setToast({ message: "Zap saved to your local workspace." });
      return result.workflow;
    } catch (error) {
      notifyError(error);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const runWorkflow = async (workflow: WorkflowRecord) => {
    setBusyAction(workflow.id);
    try {
      const { run } = await requestJson<{ run: RunRecord }>("/api/runs", { method: "POST", body: JSON.stringify({ workflowId: workflow.id }) });
      setRuns((current) => [run, ...current.filter((item) => item.id !== run.id)]);
      setWorkflows((current) => current.map((item) => item.id === workflow.id ? { ...item, runCount: item.runCount + 1, lastRunAt: run.startedAt } : item));
      setToast({ message: `Run complete · ${run.tasksUsed} task${run.tasksUsed === 1 ? "" : "s"} simulated.` });
      setSelectedRun(run);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusyAction(null);
    }
  };

  const inspectRun = async (run: RunRecord) => {
    setSelectedRun(run);
    try {
      const { run: persisted } = await requestJson<{ run: RunRecord }>(`/api/runs/${encodeURIComponent(run.id)}`);
      setSelectedRun(persisted);
    } catch (error) {
      notifyError(error);
    }
  };

  const runFromEditor = async () => {
    if (!editor) return;
    const saved = await saveEditor();
    if (!saved) return;
    setEditor(null);
    await runWorkflow(saved);
  };

  const toggleWorkflow = async (workflow: WorkflowRecord) => {
    setBusyAction(workflow.id);
    try {
      const { workflow: updated } = await requestJson<{ workflow: WorkflowRecord }>(`/api/workflows/${encodeURIComponent(workflow.id)}/toggle`, { method: "POST" });
      setWorkflows((current) => current.map((item) => item.id === updated.id ? updated : item));
      if (editor?.id === updated.id) setEditor(updated);
      setToast({ message: `Zap turned ${updated.status === "active" ? "on" : "off"}.` });
    } catch (error) { notifyError(error); }
    finally { setBusyAction(null); }
  };

  const duplicateWorkflow = async (workflow: WorkflowRecord) => {
    setBusyAction(workflow.id);
    try {
      const { workflow: copy } = await requestJson<{ workflow: WorkflowRecord }>(`/api/workflows/${encodeURIComponent(workflow.id)}/duplicate`, { method: "POST" });
      setWorkflows((current) => [copy, ...current]);
      setToast({ message: "Zap duplicated." });
    } catch (error) { notifyError(error); }
    finally { setBusyAction(null); }
  };

  const testStep = async (stepId: string) => {
    if (!editor || editor.id === "draft") return;
    setTestBusyId(stepId);
    try {
      const { result } = await requestJson<{ result: StepRun }>("/api/steps/test", { method: "POST", body: JSON.stringify({ workflowId: editor.id, stepId }) });
      setTestResults((current) => ({ ...current, [stepId]: result }));
      setToast({ message: result.status === "success" ? "Step test passed with sample data." : "Step test completed. Review the result in the builder." });
    } catch (error) { notifyError(error); }
    finally { setTestBusyId(null); }
  };

  const toggleConnection = async (connector: ConnectorDefinition) => {
    setBusyAction(connector.app);
    try {
      const { connectors: updated } = await requestJson<{ connectors: ConnectorDefinition[] }>("/api/connectors", {
        method: "PATCH",
        body: JSON.stringify({ key: connector.key, connected: !connector.connected }),
      });
      setConnectors(updated);
      setToast({ message: `${connector.app} mock connection ${connector.connected ? "paused" : "enabled"}.` });
    } catch (error) { notifyError(error); }
    finally { setBusyAction(null); }
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setView("zaps");
  };

  const uniqueApps = [...new Map(connectors.map((connector) => [connector.app, connector])).values()];
  const filteredRuns = runs.filter((run) => runFilter === "all" || run.status === runFilter);
  const rangeLabel = usageRange === "7" ? "Last 7 days" : usageRange === "30" ? "Last 30 days" : "This month";

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark"><Zap size={17} fill="white" /></span><span>zapier</span></div>
        <button className="workspace-switcher"><span className="workspace-avatar">A</span><span className="workspace-name">Alex&apos;s workspace<span className="workspace-subtitle">Free plan</span></span><ChevronDown size={14} color="#777" /></button>
        <button className="create-zap" onClick={openNewZap}><Plus size={15} /> Create Zap</button>
        <p className="side-section">Workspace</p>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={`nav-item${view === "overview" ? " active" : ""}`} onClick={() => setView("overview")}><LayoutDashboard size={16} /> Overview</button>
          <button className={`nav-item${view === "zaps" ? " active" : ""}`} onClick={() => setView("zaps")}><Workflow size={16} /> Zaps <span className="nav-count">{workflows.length || ""}</span></button>
          <button className={`nav-item${view === "history" ? " active" : ""}`} onClick={() => setView("history")}><History size={16} /> Task history</button>
          <button className={`nav-item${view === "apps" ? " active" : ""}`} onClick={() => setView("apps")}><AppWindow size={16} /> App connections</button>
        </nav>
        <p className="side-section">Pinned Zaps</p>
        <nav className="side-nav">
          {workflows.slice(0, 3).map((workflow) => <button key={workflow.id} className="nav-item" title={workflow.name} onClick={() => setEditor(workflow)}><span className="app-icon small" style={{ backgroundColor: connectors.find((connector) => connector.key === workflow.triggerConnector)?.color ?? "#ff4f00" }}>{connectors.find((connector) => connector.key === workflow.triggerConnector)?.icon ?? "Z"}</span><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{workflow.name}</span></button>)}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-note"><div className="sidebar-note-top"><span>Task usage</span><ChevronRight size={13} /></div><p>Free plan · sample usage from your local run history.</p><div className="usage-bar"><span style={{ width: `${Math.min(100, Math.max(3, (taskUsage / 750) * 100))}%` }} /></div><div className="usage-foot"><span>{taskUsage} tasks used</span><span>750</span></div></div>
        <div className="sidebar-bottom"><button className="nav-item"><Settings size={15} /> Settings</button><button className="nav-item"><CircleHelp size={15} /> Help center</button></div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs"><span>My workspace</span><ChevronRight size={13} /><strong>{pageTitle}</strong></div>
          <div className="top-actions">
            <form className="top-search" onSubmit={submitSearch}><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your Zaps" aria-label="Search workflows" /><span className="kbd">⌘ K</span></form>
            <button className="icon-button" title="Help"><CircleHelp size={17} /></button><button className="icon-button" title="Notifications"><Bell size={16} /></button><span className="avatar">AL</span>
          </div>
        </header>

        <div className="page-content">
          {loading ? <div className="loading-box"><LoaderCircle className="spinner" size={22} />Loading your workspace…</div> : loadError ? <div className="content-card empty-state"><div className="empty-state-icon"><AlertCircle size={19} /></div><strong>Couldn&apos;t load your workspace</strong><p>{loadError} Make sure MongoDB is available and the local API is running.</p><button className="primary-button button-small" onClick={() => { setLoading(true); void loadData(); }}>Try again</button></div> : <>
            <div className="page-heading"><div><div className="eyebrow">{view === "overview" ? "Saturday, December 5, 2026" : "Workspace"}</div><h1>{view === "overview" ? "Good afternoon, Alex" : pageTitle}</h1><p>{view === "overview" ? "Here’s what’s happening with your automations." : view === "zaps" ? "Create, organize, and monitor your automated workflows." : view === "history" ? "A detailed view of every task your Zaps have simulated." : "Manage your mock app connections and local connector catalog."}</p></div><div className="heading-actions"><button className="secondary-button" onClick={() => setView("history")}><Clock3 size={14} /> View task history</button><button className="primary-button" onClick={openNewZap}><Plus size={15} /> Create Zap</button></div></div>

            {view === "overview" && <>
              <div className="welcome-banner"><div className="welcome-copy"><span className="welcome-icon"><Sparkles size={17} /></span><div><strong>Your automations are in good shape</strong><span>All activity is simulated locally. No apps are contacted.</span></div></div><button className="banner-link" onClick={() => setView("apps")}>Review app connections <ArrowRight size={13} /></button></div>
              <section className="stats-grid">
                <div className="stat-card"><div className="stat-label"><span>Active Zaps</span><span className="stat-icon"><Workflow size={15} /></span></div><div className="stat-value">{activeCount}<span className="stat-trend">On</span></div><div className="stat-hint">{workflows.length - activeCount} paused</div></div>
                <div className="stat-card"><div className="stat-label"><span>Tasks used</span><span className="stat-icon"><Activity size={15} /></span></div><div className="stat-value">{taskUsage.toLocaleString()}<span className="stat-trend">+{runs.slice(0, 3).reduce((sum, run) => sum + run.tasksUsed, 0)} recent</span></div><div className="stat-hint">{rangeLabel} · local sample usage</div></div>
                <div className="stat-card"><div className="stat-label"><span>Success rate</span><span className="stat-icon"><CheckCircle2 size={15} /></span></div><div className="stat-value">{successRate}%</div><div className="stat-hint">Across {runs.length} sample runs</div></div>
                <div className="stat-card"><div className="stat-label"><span>Connected apps</span><span className="stat-icon"><AppWindow size={15} /></span></div><div className="stat-value">{uniqueConnected}<span className="stat-trend">of {uniqueApps.length}</span></div><div className="stat-hint">Mock connections available</div></div>
              </section>
              <div className="overview-grid">
                <section className="content-card">
                  <div className="card-heading"><div><h2>Your Zaps</h2><p>Keep an eye on your most-used workflows.</p></div><button className="text-button" onClick={() => setView("zaps")}>View all <ArrowRight size={13} /></button></div>
                  <div className="card-divider" />
                  <div className="workflow-toolbar"><div className="filter-tabs">{(["all", "active", "paused"] as StatusFilter[]).map((status) => <button key={status} className={`filter-tab${statusFilter === status ? " active" : ""}`} onClick={() => setStatusFilter(status)}>{status === "all" ? "All Zaps" : status === "active" ? "On" : "Off"}</button>)}</div><button className="text-button" onClick={openNewZap}><Plus size={13} /> New Zap</button></div>
                  <WorkflowTable workflows={visibleWorkflows} connectors={connectors} onEdit={setEditor} onToggle={toggleWorkflow} onDuplicate={duplicateWorkflow} onRun={runWorkflow} />
                  <div className="table-footer"><span>Showing {visibleWorkflows.length} of {workflows.length} Zaps</span><span>Synced just now</span></div>
                </section>
                <aside className="overview-side">
                  <section className="usage-card"><div className="usage-card-heading"><h3>Task usage</h3><select className="field-select" style={{ width: "auto", padding: "5px 7px", fontSize: 10 }} value={usageRange} onChange={(event) => setUsageRange(event.target.value)} aria-label="Task usage date range"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="31">This month</option></select></div><div className="usage-number">{taskUsage.toLocaleString()} <small>/ 750 tasks</small></div><div className="usage-bar"><span style={{ width: `${Math.min(100, Math.max(3, (taskUsage / 750) * 100))}%` }} /></div><div className="usage-caption"><span>{rangeLabel}</span><span>{Math.round((taskUsage / 750) * 100)}% of free plan</span></div><button className="banner-link" style={{ marginTop: 15 }} onClick={() => setView("history")}>Explore task history <ArrowRight size={12} /></button></section>
                  <section className="activity-card"><div className="card-heading"><div><h2>Recent activity</h2><p>Latest Zap runs</p></div><button className="icon-button" onClick={() => setView("history")}><MoreHorizontal size={17} /></button></div><div className="activity-list">{runs.slice(0, 4).map((run) => <button className="activity-item" key={run.id} style={{ width: "100%", border: 0, background: "transparent", textAlign: "left" }} onClick={() => { void inspectRun(run); }}><span className="activity-check">{run.status === "success" ? <Check size={13} /> : <AlertCircle size={13} />}</span><span className="activity-info"><strong>{run.workflowName}</strong><span>{run.tasksUsed} task{run.tasksUsed === 1 ? "" : "s"} · {run.status}</span></span><span className="activity-time">{new Date(run.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></button>)}</div><div className="table-footer"><span>{runs.length} runs recorded</span><button className="text-button" onClick={() => setView("history")}>See history <ChevronRight size={12} /></button></div></section>
                </aside>
              </div>
            </>}

            {view === "zaps" && <section className="content-card"><div className="card-heading"><div><h2>All Zaps <span style={{ color: "#92979b", fontWeight: 400 }}>({filteredWorkflows.length})</span></h2><p>Search, filter, edit, duplicate, or run your workflows.</p></div><button className="primary-button button-small" onClick={openNewZap}><Plus size={14} /> Create Zap</button></div><div className="card-divider" /><div className="workflow-toolbar"><div className="filter-tabs">{(["all", "active", "paused"] as StatusFilter[]).map((status) => <button key={status} className={`filter-tab${statusFilter === status ? " active" : ""}`} onClick={() => setStatusFilter(status)}>{status === "all" ? "All" : status === "active" ? "On" : "Off"}</button>)}</div><label className="top-search" style={{ width: 220 }}><Search size={13} /><input placeholder="Filter by name or folder" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div><WorkflowTable workflows={visibleWorkflows} connectors={connectors} onEdit={setEditor} onToggle={toggleWorkflow} onDuplicate={duplicateWorkflow} onRun={runWorkflow} /><div className="table-footer"><span>{filteredWorkflows.length} workflows · {activeCount} active</span><span>Workflows are stored in MongoDB</span></div></section>}

            {view === "history" && <section className="content-card"><div className="card-heading"><div><h2>Task history</h2><p>Inspect every simulated run and its step-by-step input and output.</p></div><div style={{ display: "flex", gap: 8 }}><select className="field-select" style={{ width: 142 }} value={runFilter} onChange={(event) => setRunFilter(event.target.value)} aria-label="Filter task history"><option value="all">All statuses</option><option value="success">Success</option><option value="failed">Failed</option><option value="filtered">Filtered</option></select><select className="field-select" style={{ width: 136 }} value={usageRange} onChange={(event) => setUsageRange(event.target.value)} aria-label="Filter history date range"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="31">This month</option></select></div></div><div className="card-divider" /><div className="table-wrap"><table className="history-table"><thead><tr><th>Zap run</th><th>Status</th><th>Tasks</th><th>Duration</th><th>Started</th><th /></tr></thead><tbody>{filteredRuns.filter((run) => new Date(run.startedAt).getTime() >= rangeStart).map((run) => <tr key={run.id} onClick={() => { void inspectRun(run); }} style={{ cursor: "pointer" }}><td><strong style={{ color: "#303438" }}>{run.workflowName}</strong><div style={{ marginTop: 4, color: "#979b9f", fontSize: 9 }}>Run {run.id.slice(0, 8)}</div></td><td><StatusBadge status={run.status} /></td><td>{run.tasksUsed}</td><td>{run.durationMs} ms</td><td>{new Date(run.startedAt).toLocaleString()}</td><td><button className="text-button" onClick={(event) => { event.stopPropagation(); void inspectRun(run); }}>Inspect <ChevronRight size={12} /></button></td></tr>)}</tbody></table>{filteredRuns.filter((run) => new Date(run.startedAt).getTime() >= rangeStart).length === 0 && <div className="empty-state"><div className="empty-state-icon"><History size={18} /></div><strong>No task history in this range</strong><p>Run a Zap to create a new local simulation record.</p><button className="primary-button button-small" onClick={() => setView("zaps")}><Play size={13} /> Go to Zaps</button></div>}</div><div className="table-footer"><span>{filteredRuns.filter((run) => new Date(run.startedAt).getTime() >= rangeStart).length} runs shown · usage is local sample data</span><span>{taskUsage} tasks in range</span></div></section>}

            {view === "apps" && <><div className="welcome-banner"><div className="welcome-copy"><span className="welcome-icon"><ShieldCheck size={17} /></span><div><strong>Mock app connections only</strong><span>Connecting here updates local status. No credentials or external services are used.</span></div></div><span className="banner-link"><CheckCircle2 size={13} /> Safe demo mode</span></div><div className="app-grid">{uniqueApps.map((app) => { const appConnectors = connectors.filter((connector) => connector.app === app.app); const connected = appConnectors[0]?.connected ?? false; return <article className="connector-card" key={app.app}><AppIcon connector={app} /><div className="connector-card-content"><strong>{app.app}</strong><span className={connected ? "connected-label" : "disconnected-label"}><i className="status-dot" />{connected ? "Connected · mock" : "Not connected"}</span></div><button className={connected ? "secondary-button button-small" : "primary-button button-small"} disabled={busyAction === app.app} onClick={() => toggleConnection(app)}>{busyAction === app.app ? <LoaderCircle className="spinner" size={12} /> : connected ? "Disconnect" : "Connect"}</button></article>; })}</div><section className="content-card" style={{ marginTop: 18 }}><div className="card-heading"><div><h2>Available local triggers and actions</h2><p>These are the only connectors workflows can select.</p></div><span className="status-pill success"><i className="status-dot" />{connectors.length} connectors</span></div><div className="table-wrap"><table className="history-table"><thead><tr><th>App</th><th>Event</th><th>Type</th><th>Status</th><th /></tr></thead><tbody>{connectors.map((connector) => <tr key={connector.key}><td><div style={{ display: "flex", alignItems: "center", gap: 8 }}><AppIcon connector={connector} small /><strong>{connector.app}</strong></div></td><td>{connector.event}</td><td>{connector.category}</td><td><StatusBadge status={connector.connected ? "success" : "paused"} /></td><td><span style={{ color: "#868b8f", fontSize: 10 }}>Fixture data only</span></td></tr>)}</tbody></table></div></section></>}
          </>}
        </div>
      </main>
      {editor && <WorkflowEditor workflow={editor} connectors={connectors} saving={saving} testBusyId={testBusyId} testResults={testResults} onUpdate={(patch) => setEditor((current) => current ? { ...current, ...patch } : current)} onSave={() => { void saveEditor(); }} onRun={() => { void runFromEditor(); }} onClose={() => setEditor(null)} onTest={(stepId) => { void testStep(stepId); }} />}
      {selectedRun && <RunLogModal run={selectedRun} onClose={() => setSelectedRun(null)} />}
      {toast && <div className={`toast${toast.error ? " error" : ""}`} role="status">{toast.error ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}{toast.message}</div>}
    </div>
  );
}
