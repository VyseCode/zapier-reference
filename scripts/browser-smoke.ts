import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { config } from "dotenv";
import { connectDb } from "../src/lib/db";
import { RunModel, WorkflowModel } from "../src/lib/models";

const baseUrl = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:4031";
const chromePath = process.env.CHROME_BIN ?? "/usr/bin/google-chrome";
const zapName = `Browser smoke ${Date.now()}`;
const editedName = `${zapName} edited`;
let workflowId: string | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const pageErrors: string[] = [];

config({ path: ".env.local" });

async function smoke() {
  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const home = await page.goto(baseUrl, { waitUntil: "networkidle" });
  assert.equal(home?.status(), 200, "dashboard should respond with HTTP 200");
  await page.getByRole("heading", { name: "Good afternoon, Alex" }).waitFor();
  await page.locator(".create-zap").click();

  const createDialog = page.getByRole("dialog", { name: "Create a Zap" });
  await createDialog.locator("#zap-name").fill(zapName);
  await createDialog.locator("#zap-description").fill("Automated browser verification using sample fixtures.");
  const createResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/workflows" &&
    response.request().method() === "POST",
  );
  await createDialog.getByRole("button", { name: "Save Zap" }).click();
  const createPayload = await (await createResponse).json() as { workflow: { id: string } };
  workflowId = createPayload.workflow.id;
  assert.ok(workflowId, "workflow should be persisted with a stable id");

  const editorDialog = page.getByRole("dialog", { name: "Edit Zap" });
  await editorDialog.waitFor();
  const triggerTest = editorDialog.locator(".step-card").first().getByRole("button", { name: "Test step" });
  await triggerTest.waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const button = document.querySelector<HTMLButtonElement>(".step-card .step-bottom-line button");
    return button && !button.disabled;
  });
  const stepTestResponse = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/steps/test");
  await triggerTest.click();
  const stepTest = await (await stepTestResponse).json() as { result: { status: string; output: Record<string, string> } };
  assert.equal(stepTest.result.status, "success");
  assert.equal(stepTest.result.output.first_name, "Ada");
  await page.getByText("Test passed", { exact: true }).waitFor();

  await editorDialog.locator("#zap-name").fill(editedName);
  await editorDialog.locator("#zap-description").fill("Edited, saved, and reloaded by the browser smoke test.");
  const editResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === `/api/workflows/${workflowId}` &&
    response.request().method() === "PATCH",
  );
  await editorDialog.getByRole("button", { name: "Save Zap" }).click();
  assert.equal((await (await editResponse).json() as { workflow: { name: string } }).workflow.name, editedName);

  const fullRunResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/runs" &&
    response.request().method() === "POST",
  );
  await editorDialog.locator(".builder-header .outline-button").click();
  const run = (await (await fullRunResponse).json() as { run: { id: string; status: string; workflowName: string; steps: unknown[] } }).run;
  assert.equal(run.status, "success");
  assert.equal(run.workflowName, editedName);
  assert.ok(run.steps.length >= 2);

  const logDialog = page.getByRole("dialog", { name: editedName });
  await logDialog.waitFor();
  assert.ok(await logDialog.locator(".log-step").count() >= 2, "run log should display per-step details");
  const persistedLog = await page.request.get(`${baseUrl}/api/runs/${run.id}`);
  assert.equal(persistedLog.status(), 200, "run log should reload from MongoDB");
  assert.equal((await persistedLog.json() as { run: { id: string } }).run.id, run.id);
  await page.getByLabel("Close run log").click();

  await page.locator(".sidebar .nav-item").filter({ hasText: "Task history" }).click();
  const historyRow = page.getByRole("row").filter({ hasText: editedName }).first();
  await historyRow.waitFor();
  await historyRow.click();
  await page.getByRole("dialog", { name: editedName }).waitFor();
  await page.getByLabel("Close run log").click();

  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Good afternoon, Alex" }).waitFor();
  await page.locator(".sidebar .nav-item").filter({ hasText: "Zaps" }).click();
  await page.getByPlaceholder("Filter by name or folder").fill("Browser smoke");
  const persistedWorkflow = page.getByRole("button", { name: editedName, exact: true });
  await persistedWorkflow.waitFor();
  await persistedWorkflow.click();
  const persistedDialog = page.getByRole("dialog", { name: "Edit Zap" });
  assert.equal(await persistedDialog.locator("#zap-name").inputValue(), editedName);
  assert.equal(await persistedDialog.locator("#zap-description").inputValue(), "Edited, saved, and reloaded by the browser smoke test.");
  await persistedDialog.locator(".builder-header .modal-close").click();

  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join("; ")}`);
  console.log("Browser smoke passed: create → step test → edit → full run → inspect logs → reload persistence.");
}

smoke()
  .catch((error: unknown) => {
    console.error("Browser smoke failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    if (workflowId) {
      try {
        await connectDb();
        await RunModel.deleteMany({ workflowId });
        await WorkflowModel.deleteOne({ id: workflowId });
        console.log("Removed only the browser-smoke workflow and its run records.");
      } catch (error) {
        console.error("Browser-smoke cleanup failed:", error);
        process.exitCode = 1;
      } finally {
        const mongoose = await import("mongoose");
        await mongoose.default.disconnect();
      }
    }
  });
