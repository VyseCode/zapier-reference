import { apiError } from "@/lib/http";
import { connectDb } from "@/lib/db";
import { WorkflowModel } from "@/lib/models";

export async function GET() {
  try {
    await connectDb();
    const workflows = await WorkflowModel.countDocuments();
    return Response.json({ status: "ok", database: "connected", workflows });
  } catch (error) {
    return apiError(error);
  }
}
