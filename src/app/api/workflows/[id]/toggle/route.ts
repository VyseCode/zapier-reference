import { apiError } from "@/lib/http";
import { toggleWorkflow } from "@/lib/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const workflow = await toggleWorkflow(id);
    return workflow
      ? Response.json({ workflow })
      : Response.json({ error: "Workflow not found." }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}
