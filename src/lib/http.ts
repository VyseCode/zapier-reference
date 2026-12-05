import { ZodError } from "zod";

export function apiError(error: unknown) {
  if (error instanceof ZodError) {
    return Response.json({ error: "Please check the submitted fields.", details: error.issues }, { status: 400 });
  }
  if (error instanceof SyntaxError) {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (error instanceof Error && /connector|trigger|step IDs|branch actions/i.test(error.message)) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  console.error("API request failed:", error);
  return Response.json({ error: "The local service could not complete this request." }, { status: 500 });
}

export async function readJson(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new SyntaxError("Request body must be valid JSON.");
  }
}
