import { apiError, readJson } from "@/lib/http";
import { listRuns, recordWorkflowRun } from "@/lib/service";
import { runWorkflowSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const runs = await listRuns({
      workflowId: url.searchParams.get("workflowId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    return Response.json({ runs });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { workflowId } = runWorkflowSchema.parse(await readJson(request));
    const run = await recordWorkflowRun(workflowId);
    return run ? Response.json({ run }, { status: 201 }) : Response.json({ error: "Workflow not found." }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}
