import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { autoPlanWeekForUser, getPlannerWeekForUser } from "@/lib/smart-planner";

export async function GET(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const searchParams = new URL(request.url).searchParams;
    const weekStart = searchParams.get("weekStart") ?? undefined;

    await autoPlanWeekForUser(auth.userId, {
      mode: "rebalance",
      startDate: weekStart ?? undefined,
    });

    const payload = await getPlannerWeekForUser(auth.userId, {
      startDate: weekStart ?? undefined,
    });

    return ok(payload);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load planner.", 500);
  }
}
