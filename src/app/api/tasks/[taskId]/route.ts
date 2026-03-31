import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { dbQuery } from "@/lib/db";
import { handleTaskCompletion } from "@/lib/gamification";
import {
  type PlannerDifficulty,
  type PlannerStatus,
  isValidPlannerDifficulty,
  isValidPlannerStatus,
  updatePlannerTaskForUser,
} from "@/lib/smart-planner";

type Context = {
  params: Promise<{ taskId: string }>;
};

export async function PATCH(request: Request, context: Context) {
  try {
    const auth = await requireOnboardedAuth(request);
    const { taskId } = await context.params;
    const body = await request.json();
    let previousStatus: string | null = null;

    const statusRaw = body.status == null ? undefined : String(body.status).trim().toLowerCase();
    const plannedFor =
      body.plannedFor === undefined
        ? undefined
        : body.plannedFor === null || String(body.plannedFor).trim() === ""
          ? null
          : String(body.plannedFor).trim();
    const priority = body.priority === undefined ? undefined : Number(body.priority);
    const difficultyRaw =
      body.difficulty === undefined
        ? undefined
        : String(body.difficulty).trim().toLowerCase();
    const estimatedMinutes =
      body.estimatedMinutes === undefined ? undefined : Number(body.estimatedMinutes);
    const dueDate =
      body.dueDate === undefined
        ? undefined
        : body.dueDate === null || String(body.dueDate).trim() === ""
          ? null
          : String(body.dueDate).trim();

    if (statusRaw && !isValidPlannerStatus(statusRaw)) {
      return fail("Invalid task status. Allowed: todo, doing, done, skipped.");
    }

    if (plannedFor != null && !/^\d{4}-\d{2}-\d{2}$/.test(plannedFor)) {
      return fail("plannedFor must be YYYY-MM-DD.");
    }

    if (priority !== undefined && (!Number.isFinite(priority) || priority < 1 || priority > 5)) {
      return fail("Priority must be between 1 and 5.");
    }

    if (difficultyRaw !== undefined && !isValidPlannerDifficulty(difficultyRaw)) {
      return fail("Difficulty must be easy, moderate, or hard.");
    }

    if (
      estimatedMinutes !== undefined &&
      (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 15 || estimatedMinutes > 240)
    ) {
      return fail("Estimated minutes must be between 15 and 240.");
    }

    if (dueDate != null && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return fail("dueDate must be YYYY-MM-DD.");
    }

    const status: PlannerStatus | undefined = statusRaw as PlannerStatus | undefined;
    const difficulty: PlannerDifficulty | undefined = difficultyRaw as
      | PlannerDifficulty
      | undefined;

    if (status === "done") {
      const previous = await dbQuery<{ status: string | null }>(
        `
          SELECT status
          FROM tasks
          WHERE id = $1::uuid
            AND user_id = $2::uuid
          LIMIT 1
        `,
        [taskId, auth.userId],
      );
      previousStatus = previous.rows[0]?.status ?? null;
    }

    const task = await updatePlannerTaskForUser(auth.userId, taskId, {
      status,
      plannedFor,
      priority,
      difficulty,
      estimatedMinutes,
      dueDate,
    });

    if (status === "done" && previousStatus !== "done" && task.status === "done") {
      await handleTaskCompletion(auth.userId, taskId);
    }

    return ok({ task });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not update task.", 500);
  }
}
