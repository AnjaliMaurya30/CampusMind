import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { autoPlanWeekForUser, getDashboardSmartPayload } from "@/lib/smart-planner";

export async function GET(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);

    await autoPlanWeekForUser(auth.userId, { mode: "rebalance" });
    const data = await getDashboardSmartPayload(auth.userId);

    return ok(data);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load dashboard.", 500);
  }
}
