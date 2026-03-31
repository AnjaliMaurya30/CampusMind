import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { getBestPeerMatches } from "@/lib/peer-exchange";

export async function GET(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const payload = await getBestPeerMatches(auth.userId);
    return ok(payload);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail("Could not load peer matches.", 500);
  }
}
