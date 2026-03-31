import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { updateDb } from "@/lib/db";
import {
  generateWeeklyPlan,
  getPlannerView,
  markOverdueAsMissed,
  rescheduleMissedTasks,
} from "@/lib/planner";

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json();
    const weekStart = String(body.weekStart ?? "").trim() || undefined;

    const payload = await updateDb(auth, (db) => {
      const overdueMarked = markOverdueAsMissed(db, auth.userId);
      const moved = rescheduleMissedTasks(db, auth.userId, weekStart);
      const generated = generateWeeklyPlan(db, auth.userId, weekStart);
      const planner = getPlannerView(db, auth.userId, weekStart);

      return {
        overdueMarked,
        rescheduled: moved.moved,
        created: generated.created,
        planner,
      };
    });

    return ok(payload);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not generate weekly plan.", 500);
  }
}
