import { CONNECTORS } from "./connectors";
import type { WorkflowRecord } from "./types";

const step = (
  id: string,
  kind: "trigger" | "action" | "filter" | "path",
  label: string,
  connectorKey = "",
  config: Record<string, string | boolean> = {},
) => ({ id, kind, label, connectorKey, config, enabled: true });

export const SEEDED_WORKFLOWS: WorkflowRecord[] = [
  {
    id: "zap-launch-leads",
    name: "Send new launch leads to the team",
    description: "Keep the launch crew in the loop when someone raises their hand.",
    status: "active",
    triggerConnector: "typeform.new_response",
    folder: "Marketing",
    runCount: 42,
    steps: [
      step("s1", "trigger", "New response in Typeform", "typeform.new_response", { form: "Product launch interest" }),
      step("s2", "filter", "Only continue for qualified companies", "", { field: "company", operator: "contains", value: "Northstar" }),
      step("s3", "action", "Create row in Google Sheets", "google_sheets.create_row"),
      step("s4", "action", "Send channel message in Slack", "slack.send_message"),
    ],
  },
  {
    id: "zap-weekly-digest",
    name: "Monday lead digest",
    description: "A weekly sample digest routed to the launch channel.",
    status: "active",
    triggerConnector: "schedule.every_week",
    folder: "Marketing",
    runCount: 26,
    steps: [
      step("s1", "trigger", "Every week in Schedule by Zapier", "schedule.every_week", { day: "Monday" }),
      step("s2", "path", "Route by weekday", "", { field: "day", operator: "equals", value: "Monday" }),
      step("s3", "action", "Send channel message in Slack", "slack.send_message"),
    ],
  },
  {
    id: "zap-contact-notes",
    name: "Save new contacts to launch notes",
    description: "Create a tidy page for each new CRM contact fixture.",
    status: "active",
    triggerConnector: "hubspot.new_contact",
    folder: "Sales",
    runCount: 18,
    steps: [
      step("s1", "trigger", "New contact in HubSpot", "hubspot.new_contact", { list: "New product leads" }),
      step("s2", "action", "Create database item in Notion", "notion.create_page"),
    ],
  },
  {
    id: "zap-sheet-followup",
    name: "Follow up on new sheet rows",
    description: "Draft a thank-you email from the local sample row.",
    status: "active",
    triggerConnector: "google_sheets.new_row",
    folder: "Sales",
    runCount: 12,
    steps: [
      step("s1", "trigger", "New spreadsheet row in Google Sheets", "google_sheets.new_row"),
      step("s2", "filter", "Only continue when an email is present", "", { field: "email", operator: "exists", value: "" }),
      step("s3", "action", "Send email in Gmail", "gmail.send_email"),
    ],
  },
  {
    id: "zap-welcome-note",
    name: "Welcome new product explorers",
    description: "A paused starter workflow for the onboarding team.",
    status: "paused",
    triggerConnector: "typeform.new_response",
    folder: "Onboarding",
    runCount: 5,
    steps: [
      step("s1", "trigger", "New response in Typeform", "typeform.new_response"),
      step("s2", "action", "Send email in Gmail", "gmail.send_email"),
    ],
  },
  {
    id: "zap-request-routing",
    name: "Route product guide requests",
    description: "Log interested teams and add them to the sample CRM.",
    status: "active",
    triggerConnector: "typeform.new_response",
    folder: "Marketing",
    runCount: 9,
    steps: [
      step("s1", "trigger", "New response in Typeform", "typeform.new_response"),
      step("s2", "filter", "Continue when response mentions a guide", "", { field: "response", operator: "contains", value: "guide" }),
      step("s3", "action", "Create contact in HubSpot", "hubspot.create_contact"),
      step("s4", "action", "Create database item in Notion", "notion.create_page"),
    ],
  },
];

export { CONNECTORS };
