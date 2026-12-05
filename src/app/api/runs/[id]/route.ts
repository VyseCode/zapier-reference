import { apiError } from "@/lib/http";
import { getRun } from "@/lib/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const run = await getRun(id);
    return run ? Response.json({ run }) : Response.json({ error: "Run not found." }, { status: 404 });
  } catch (error) {
    return apiError(error);
  }
}
