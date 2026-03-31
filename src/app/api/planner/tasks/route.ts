import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import {
  createPlannerTaskForUser,
  isValidPlannerDifficulty,
} from "@/lib/smart-planner";

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json();
    const title = String(body.title ?? "").trim();
    const priority = Number(body.priority ?? 3);
    const difficulty = String(body.difficulty ?? "moderate").trim().toLowerCase();
    const estimatedMinutes = Number(body.estimatedMinutes ?? 50);
    const dueDateRaw = body.dueDate == null ? null : String(body.dueDate).trim();
    const dueDate = dueDateRaw ? dueDateRaw : null;
    const plannedForRaw = body.plannedFor == null ? null : String(body.plannedFor).trim();
    const plannedFor = plannedForRaw ? plannedForRaw : null;

    if (!title) {
      return fail("Task title is required.");
    }

    if (!Number.isFinite(priority) || priority < 1 || priority > 5) {
      return fail("Priority must be between 1 and 5.");
    }

    if (!isValidPlannerDifficulty(difficulty)) {
      return fail("Difficulty must be easy, moderate, or hard.");
    }

    if (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 15 || estimatedMinutes > 240) {
      return fail("Estimated minutes must be between 15 and 240.");
    }

    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return fail("Due date format must be YYYY-MM-DD.");
    }

    if (plannedFor && !/^\d{4}-\d{2}-\d{2}$/.test(plannedFor)) {
      return fail("Planned date format must be YYYY-MM-DD.");
    }

    const task = await createPlannerTaskForUser(auth.userId, {
      title,
      priority,
      difficulty,
      estimatedMinutes,
      dueDate,
      plannedFor: plannedFor ?? dueDate ?? null,
    });

    return ok({ task }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not add task.", 500);
  }
}
