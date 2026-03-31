import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { syncPlannerMilestones } from "@/lib/gamification";
import { autoPlanWeekForUser, getPlannerWeekForUser } from "@/lib/smart-planner";

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json().catch(() => ({}));
    const startDate = String(body.startDate ?? "").trim() || undefined;

    const summary = await autoPlanWeekForUser(auth.userId, { mode: "rebalance", startDate });
    await syncPlannerMilestones(auth.userId);
    const planner = await getPlannerWeekForUser(auth.userId, { startDate });

    return ok({ summary, planner });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not rebalance tasks.", 500);
  }
}
