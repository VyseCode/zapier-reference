import { apiError, readJson } from "@/lib/http";
import { createWorkflow, listWorkflows } from "@/lib/service";
import { createWorkflowSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const workflows = await listWorkflows({
      q: url.searchParams.get("q") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      folder: url.searchParams.get("folder") ?? undefined,
    });
    return Response.json({ workflows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = createWorkflowSchema.parse(await readJson(request));
    const workflow = await createWorkflow(payload);
    return Response.json({ workflow }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
