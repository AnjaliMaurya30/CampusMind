import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { sendPeerRequest } from "@/lib/peer-exchange";

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json();
    const toUser = String(body.to_user ?? "").trim();
    const message = body.message == null ? undefined : String(body.message);

    if (!toUser) {
      return fail("to_user is required.");
    }

    const payload = await sendPeerRequest(auth.userId, toUser, message);
    return ok(payload);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail(error instanceof Error ? error.message : "Could not send request.", 500);
  }
}
