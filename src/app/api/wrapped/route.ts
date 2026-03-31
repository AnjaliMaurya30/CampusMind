import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { getWrappedAnalytics } from "@/lib/wrapped-analytics";

export async function GET(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);

    return ok(await getWrappedAnalytics(auth.userId));
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load study wrapped.", 500);
  }
}
