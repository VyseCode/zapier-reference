import { apiError, readJson } from "@/lib/http";
import { getWorkflow, updateWorkflow } from "@/lib/service";
import { updateWorkflowSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const workflow = await getWorkflow(id);
    return workflow
      ? Response.json({ workflow })
      : Response.json({ error: "Workflow not found." }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const payload = updateWorkflowSchema.parse(await readJson(request));
    const workflow = await updateWorkflow(id, payload);
    return workflow
      ? Response.json({ workflow })
      : Response.json({ error: "Workflow not found." }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}
