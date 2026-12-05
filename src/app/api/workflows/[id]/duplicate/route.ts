import { apiError } from "@/lib/http";
import { duplicateWorkflow } from "@/lib/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const workflow = await duplicateWorkflow(id);
    return workflow
      ? Response.json({ workflow }, { status: 201 })
      : Response.json({ error: "Workflow not found." }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}
