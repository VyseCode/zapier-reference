import { apiError, readJson } from "@/lib/http";
import { getConnectors, setConnectorConnection } from "@/lib/service";
import { z } from "zod";

export async function GET() {
  try {
    return Response.json({ connectors: await getConnectors() });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = z.object({ key: z.string().min(1).max(100), connected: z.boolean() }).parse(await readJson(request));
    const connectors = await setConnectorConnection(body.key, body.connected);
    return Response.json({ connectors });
  } catch (error) {
    return apiError(error);
  }
}
