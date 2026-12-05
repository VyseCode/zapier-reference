import { apiError, readJson } from "@/lib/http";
import { testWorkflowStep } from "@/lib/service";
import { testStepSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { workflowId, stepId } = testStepSchema.parse(await readJson(request));
    const result = await testWorkflowStep(workflowId, stepId);
    return result ? Response.json({ result }) : Response.json({ error: "Workflow step not found." }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}
