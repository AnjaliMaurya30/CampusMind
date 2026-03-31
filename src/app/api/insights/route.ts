import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { getInsightsAnalytics } from "@/lib/insights-analytics";
import { createServerSupabaseForToken } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const supabase = createServerSupabaseForToken(auth.accessToken);

    return ok(await getInsightsAnalytics(supabase, auth.userId));
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load insights.", 500);
  }
}
