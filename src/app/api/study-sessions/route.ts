import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { dbQuery } from "@/lib/db";
import { handleSessionLogged } from "@/lib/gamification";

type SessionRow = {
  id: string;
  user_id: string;
  subject_id: string | null;
  task_id: string | null;
  duration_minutes: number;
  started_at: string;
  ended_at: string;
  difficulty: string | null;
  created_at: string;
};

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json();

    const durationMinutes = Math.floor(Number(body.durationMinutes ?? body.duration_minutes ?? 0));
    const subjectIdRaw =
      body.subjectId == null ? body.subject_id : body.subjectId ?? body.subject_id;
    const taskIdRaw = body.taskId == null ? body.task_id : body.taskId ?? body.task_id;
    const startedAtRaw =
      body.startedAt == null ? body.started_at : body.startedAt ?? body.started_at;
    const endedAtRaw = body.endedAt == null ? body.ended_at : body.endedAt ?? body.ended_at;
    const difficultyRaw =
      body.difficulty == null ? null : String(body.difficulty).trim().toLowerCase();

    if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 720) {
      return fail("durationMinutes must be between 5 and 720.");
    }

    const subjectId =
      subjectIdRaw == null || String(subjectIdRaw).trim() === "" ? null : String(subjectIdRaw).trim();
    const taskId = taskIdRaw == null || String(taskIdRaw).trim() === "" ? null : String(taskIdRaw).trim();

    if (subjectId && !isUuid(subjectId)) {
      return fail("subjectId must be a valid UUID.");
    }

    if (taskId && !isUuid(taskId)) {
      return fail("taskId must be a valid UUID.");
    }

    const now = new Date();
    const endedAt = endedAtRaw ? new Date(String(endedAtRaw)) : now;
    if (Number.isNaN(endedAt.getTime())) {
      return fail("endedAt must be a valid ISO datetime.");
    }

    const startedAt = startedAtRaw
      ? new Date(String(startedAtRaw))
      : new Date(endedAt.getTime() - durationMinutes * 60_000);
    if (Number.isNaN(startedAt.getTime())) {
      return fail("startedAt must be a valid ISO datetime.");
    }

    if (startedAt.getTime() > endedAt.getTime()) {
      return fail("startedAt cannot be after endedAt.");
    }

    const difficulty =
      difficultyRaw === "easy" || difficultyRaw === "moderate" || difficultyRaw === "hard"
        ? difficultyRaw
        : null;

    const inserted = await dbQuery<SessionRow>(
      `
        INSERT INTO study_sessions (
          user_id,
          subject_id,
          task_id,
          duration_minutes,
          started_at,
          ended_at,
          difficulty,
          created_at,
          updated_at
        )
        VALUES (
          $1::uuid,
          $2::uuid,
          $3::uuid,
          $4::int,
          $5::timestamptz,
          $6::timestamptz,
          $7,
          NOW(),
          NOW()
        )
        RETURNING
          id::text,
          user_id::text,
          subject_id::text,
          task_id::text,
          duration_minutes,
          started_at::text,
          ended_at::text,
          difficulty,
          created_at::text
      `,
      [
        auth.userId,
        subjectId,
        taskId,
        durationMinutes,
        startedAt.toISOString(),
        endedAt.toISOString(),
        difficulty,
      ],
    );

    const session = inserted.rows[0];
    if (!session) {
      return fail("Could not log session.", 500);
    }

    const gamification = await handleSessionLogged(auth.userId, durationMinutes, endedAt);

    return ok(
      {
        session,
        gamification,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail(error instanceof Error ? error.message : "Could not log session.", 500);
  }
}
