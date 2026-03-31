import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { respondToPeerRequest } from "@/lib/peer-exchange";

type Context = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: Context) {
  try {
    const auth = await requireOnboardedAuth(request);
    const { id } = await context.params;
    const body = await request.json();
    const action = String(body.action ?? "").trim().toLowerCase();

    if (action !== "accept" && action !== "decline") {
      return fail('Action must be "accept" or "decline".');
    }

    const payload = await respondToPeerRequest(auth.userId, id, action);
    return ok(payload);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail(error instanceof Error ? error.message : "Could not respond to request.", 500);
  }
}
