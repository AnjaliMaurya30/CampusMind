import type { PoolClient } from "pg";

import { addDays, daysBetween, fromDateKey, toDateKey, todayKey } from "@/lib/dates";
import { dbQuery, withDbTransaction } from "@/lib/db";
import { getNextMilestone, getUserBadges } from "@/lib/gamification";

export type PlannerDifficulty = "easy" | "moderate" | "hard";
export type PlannerStatus = "todo" | "doing" | "done" | "skipped";

export type PlannerTask = {
  id: string;
  title: string;
  status: PlannerStatus;
  priority: number;
  priorityLabel: "low" | "medium" | "high";
  difficulty: PlannerDifficulty;
  estimatedMinutes: number;
  dueDate: string | null;
  plannedFor: string | null;
  orderInDay: number | null;
  completedAt: string | null;
  createdAt: string;
  subjectId: string | null;
  subjectName: string | null;
  reasons: string[];
};

export type PlannerDay = {
  date: string;
  capacityMinutes: number;
  scheduledMinutes: number;
  remainingMinutes: number;
  tasks: PlannerTask[];
};

export type PlannerViewPayload = {
  weekDates: string[];
  profile: {
    dailyStudyHours: number;
    preferredStudyTime: "morning" | "afternoon" | "evening" | null;
  };
  subjects: Array<{ id: string; name: string }>;
  tasksByDate: PlannerDay[];
  summary: {
    totalScheduled: number;
    totalCompleted: number;
    totalPending: number;
    totalSkipped: number;
    unscheduledPending: number;
  };
  groups: {
    overdue: PlannerTask[];
    dueSoon: PlannerTask[];
    completed: PlannerTask[];
  };
  recommendations: string[];
};

export type AutoplanSummary = {
  mode: "autoplan" | "rebalance";
  windowStart: string;
  windowEnd: string;
  dailyCapacityMinutes: number;
  scheduledByDay: Array<{ date: string; count: number }>;
  unscheduledCount: number;
  movedFromPastCount: number;
  assignedCount: number;
};

type ProfilePlanRow = {
  id: string;
  name: string | null;
  field_of_study: string | null;
  semester: number | null;
  daily_study_hours: number | null;
  preferred_study_time: string | null;
};

type TaskRow = {
  id: string;
  title: string;
  subject_id: string | null;
  status: string | null;
  priority: number | null;
  difficulty: string | null;
  estimated_minutes: number | null;
  due_date: string | null;
  planned_for: string | null;
  order_in_day: number | null;
  completed_at: string | null;
  created_at: string;
};

const ALLOWED_DIFFICULTIES: PlannerDifficulty[] = ["easy", "moderate", "hard"];
const ALLOWED_STATUSES: PlannerStatus[] = ["todo", "doing", "done", "skipped"];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeDifficulty(value: string | null | undefined): PlannerDifficulty {
  const normalized = String(value ?? "moderate").toLowerCase();
  if (normalized === "easy" || normalized === "hard") {
    return normalized;
  }
  return "moderate";
}

function normalizeStatus(value: string | null | undefined): PlannerStatus {
  const normalized = String(value ?? "todo").toLowerCase();
  if (
    normalized === "todo" ||
    normalized === "doing" ||
    normalized === "done" ||
    normalized === "skipped"
  ) {
    return normalized;
  }
  return "todo";
}

function normalizePreferredStudyTime(
  value: string | null | undefined,
): "morning" | "afternoon" | "evening" | null {
  if (!value) {
    return null;
  }
  const normalized = value.toLowerCase();
  if (normalized === "morning" || normalized === "afternoon" || normalized === "evening") {
    return normalized;
  }
  return null;
}

function priorityLabel(priority: number): "low" | "medium" | "high" {
  if (priority >= 4) return "high";
  if (priority <= 2) return "low";
  return "medium";
}

function normalizeTaskRow(row: TaskRow): PlannerTask {
  const priority = clamp(Number(row.priority ?? 3), 1, 5);
  return {
    id: row.id,
    title: row.title,
    status: normalizeStatus(row.status),
    priority,
    priorityLabel: priorityLabel(priority),
    difficulty: normalizeDifficulty(row.difficulty),
    estimatedMinutes: clamp(Number(row.estimated_minutes ?? 50), 15, 240),
    dueDate: row.due_date,
    plannedFor: row.planned_for,
    orderInDay: row.order_in_day == null ? null : Number(row.order_in_day),
    completedAt: row.completed_at,
    createdAt: row.created_at,
    subjectId: row.subject_id,
    subjectName: null,
    reasons: [],
  };
}

function buildSevenDayWindow(startDate?: string): string[] {
  const start = startDate ? fromDateKey(startDate) : fromDateKey(todayKey());
  return Array.from({ length: 7 }, (_, index) => toDateKey(addDays(start, index)));
}

function difficultyScore(difficulty: PlannerDifficulty): number {
  if (difficulty === "easy") return 1;
  if (difficulty === "hard") return 3;
  return 2;
}

function dueSortValue(dueDate: string | null): string {
  return dueDate ?? "9999-12-31";
}

function computeTaskScore(
  task: PlannerTask,
  today: string,
  applyMissPenalty: boolean,
  wasPlannedInPast: boolean,
): number {
  const daysToDue = task.dueDate ? Math.max(daysBetween(today, task.dueDate), 1) : 9999;
  const baseScore =
    3 * clamp(task.priority, 1, 5) +
    40 / daysToDue +
    2 * difficultyScore(task.difficulty);
  return applyMissPenalty && wasPlannedInPast ? baseScore + 5 : baseScore;
}

function buildSchedulingReasons(
  task: PlannerTask,
  day: PlannerDay | null,
  today: string,
): string[] {
  const reasons: string[] = [];
  const daysToDue = task.dueDate ? daysBetween(today, task.dueDate) : null;

  if (task.priority >= 4) {
    reasons.push("High priority");
  }
  if (daysToDue != null && daysToDue <= 2) {
    reasons.push("Deadline close");
  }
  if (task.difficulty === "hard") {
    reasons.push("Deep work slot");
  }
  if (day && day.remainingMinutes <= 60) {
    reasons.push("Fits available capacity");
  }
  if (task.plannedFor && task.dueDate && task.plannedFor < task.dueDate) {
    reasons.push("Placed ahead of deadline");
  }

  return reasons.slice(0, 3);
}

function buildPlannerRecommendations(
  tasksByDate: PlannerDay[],
  allTasks: PlannerTask[],
  weekDates: string[],
  today: string,
): string[] {
  const tips: string[] = [];
  const overloadedDay = tasksByDate.find((day) => day.remainingMinutes < 30 && day.tasks.length >= 3);
  if (overloadedDay) {
    tips.push(`You are overloaded on ${overloadedDay.date}. Move one low priority task forward.`);
  }

  const overdueCount = allTasks.filter(
    (task) =>
      (task.status === "todo" || task.status === "doing") &&
      ((task.dueDate && task.dueDate < today) || (task.plannedFor && task.plannedFor < today)),
  ).length;
  if (overdueCount > 0) {
    tips.push(`${overdueCount} task${overdueCount > 1 ? "s are" : " is"} overdue. Rebalance to reduce carry-over pressure.`);
  }

  const dueSoonCount = allTasks.filter(
    (task) =>
      (task.status === "todo" || task.status === "doing") &&
      task.dueDate != null &&
      daysBetween(today, task.dueDate) >= 0 &&
      daysBetween(today, task.dueDate) <= 2,
  ).length;
  if (dueSoonCount > 0) {
    tips.push(`${dueSoonCount} task${dueSoonCount > 1 ? "s are" : " is"} due soon. Protect your next deep session for them.`);
  }

  const quietDays = tasksByDate.filter((day) => day.tasks.length === 0).length;
  if (quietDays >= 2) {
    tips.push("You still have light capacity this week. Pull one backlog item into an open day.");
  }

  const highLoadSubjects = new Map<string, number>();
  for (const task of allTasks) {
    if (!task.subjectName) continue;
    highLoadSubjects.set(task.subjectName, (highLoadSubjects.get(task.subjectName) ?? 0) + 1);
  }
  const maxSubject = [...highLoadSubjects.entries()].sort((a, b) => b[1] - a[1])[0];
  if (maxSubject && maxSubject[1] >= 3) {
    tips.push(`${maxSubject[0]} has the heaviest load this week. Break it into two smaller wins.`);
  }

  return tips.slice(0, 4);
}

async function getPlanningProfile(
  client: PoolClient | null,
  userId: string,
): Promise<ProfilePlanRow | null> {
  const query = `
    SELECT
      id::text,
      name,
      field_of_study,
      semester,
      daily_study_hours,
      preferred_study_time
    FROM profiles
    WHERE id = $1::uuid
    LIMIT 1
  `;

  const result = client
    ? await client.query<ProfilePlanRow>(query, [userId])
    : await dbQuery<ProfilePlanRow>(query, [userId]);

  return (result.rows[0] as ProfilePlanRow | undefined) ?? null;
}

async function getActiveTasksForScheduling(client: PoolClient, userId: string): Promise<PlannerTask[]> {
  const result = await client.query<TaskRow>(
    `
      SELECT
        id::text,
        title,
        subject_id::text,
        status,
        priority,
        difficulty,
        estimated_minutes,
        due_date::text,
        planned_for::text,
        order_in_day,
        completed_at::text,
        created_at::text
      FROM tasks
      WHERE user_id = $1::uuid
        AND status IN ('todo', 'doing')
      ORDER BY created_at ASC
      FOR UPDATE
    `,
    [userId],
  );
  return result.rows.map(normalizeTaskRow);
}

export async function autoPlanWeekForUser(
  userId: string,
  options: { mode: "autoplan" | "rebalance"; startDate?: string },
): Promise<AutoplanSummary> {
  const windowDates = buildSevenDayWindow(options.startDate);
  const windowStart = windowDates[0];
  const windowEnd = windowDates[windowDates.length - 1];

  return withDbTransaction(async (client) => {
    const profile = await getPlanningProfile(client, userId);
    const dailyStudyHours = clamp(Number(profile?.daily_study_hours ?? 3), 1, 12);
    const dailyCapacityMinutes = dailyStudyHours * 60;
    const today = windowStart;

    const activeTasks = await getActiveTasksForScheduling(client, userId);

    const candidateTasks = activeTasks.filter(
      (task) => task.plannedFor == null || task.plannedFor < windowStart,
    );

    const candidateIds = new Set(candidateTasks.map((task) => task.id));

    const lockedTasks = activeTasks.filter(
      (task) =>
        !candidateIds.has(task.id) &&
        Boolean(task.plannedFor) &&
        task.plannedFor! >= windowStart &&
        task.plannedFor! <= windowEnd,
    );

    const remainingByDay = new Map(windowDates.map((date) => [date, dailyCapacityMinutes]));
    const orderByDay = new Map<string, number>();

    for (const task of lockedTasks) {
      if (!task.plannedFor) continue;
      const currentRemaining = remainingByDay.get(task.plannedFor) ?? dailyCapacityMinutes;
      remainingByDay.set(task.plannedFor, Math.max(0, currentRemaining - task.estimatedMinutes));
      orderByDay.set(task.plannedFor, Math.max(orderByDay.get(task.plannedFor) ?? 0, task.orderInDay ?? 0));
    }

    const scoredCandidates = candidateTasks
      .map((task) => {
        const wasPlannedInPast = Boolean(task.plannedFor && task.plannedFor < windowStart);
        const score = computeTaskScore(task, today, options.mode === "rebalance", wasPlannedInPast);
        return { task, score, wasPlannedInPast };
      })
      .sort((a, b) => {
        const diff = b.score - a.score;
        if (Math.abs(diff) < 0.001) {
          return dueSortValue(a.task.dueDate).localeCompare(dueSortValue(b.task.dueDate));
        }
        if (Math.abs(diff) < 0.35) {
          return dueSortValue(a.task.dueDate).localeCompare(dueSortValue(b.task.dueDate));
        }
        return diff;
      });

    let movedFromPastCount = 0;
    let assignedCount = 0;

    for (const candidate of scoredCandidates) {
      let assignedDate: string | null = null;

      for (const date of windowDates) {
        const remaining = remainingByDay.get(date) ?? 0;
        if (remaining >= candidate.task.estimatedMinutes) {
          assignedDate = date;
          remainingByDay.set(date, remaining - candidate.task.estimatedMinutes);
          orderByDay.set(date, (orderByDay.get(date) ?? 0) + 1);
          break;
        }
      }

      const orderInDay = assignedDate ? (orderByDay.get(assignedDate) ?? 1) : null;
      if (assignedDate) {
        assignedCount += 1;
      }
      if (candidate.wasPlannedInPast && assignedDate) {
        movedFromPastCount += 1;
      }

      await client.query(
        `
          UPDATE tasks
          SET
            planned_for = $1::date,
            order_in_day = $2,
            updated_at = NOW()
          WHERE id = $3::uuid
            AND user_id = $4::uuid
        `,
        [assignedDate, orderInDay, candidate.task.id, userId],
      );
    }

    const scheduledResult = await client.query<{ planned_for: string; count: string }>(
      `
        SELECT planned_for::text, COUNT(*)::text AS count
        FROM tasks
        WHERE user_id = $1::uuid
          AND status IN ('todo', 'doing')
          AND planned_for BETWEEN $2::date AND $3::date
        GROUP BY planned_for
      `,
      [userId, windowStart, windowEnd],
    );

    const scheduledMap = new Map(
      scheduledResult.rows.map((row) => [row.planned_for, Number(row.count ?? "0")]),
    );

    const unscheduledResult = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM tasks
        WHERE user_id = $1::uuid
          AND status IN ('todo', 'doing')
          AND planned_for IS NULL
      `,
      [userId],
    );

    const unscheduledCount = Number(unscheduledResult.rows[0]?.count ?? "0");

    return {
      mode: options.mode,
      windowStart,
      windowEnd,
      dailyCapacityMinutes,
      scheduledByDay: windowDates.map((date) => ({
        date,
        count: scheduledMap.get(date) ?? 0,
      })),
      unscheduledCount,
      movedFromPastCount,
      assignedCount,
    };
  });
}

export async function getPlannerWeekForUser(
  userId: string,
  options?: { startDate?: string },
): Promise<PlannerViewPayload> {
  const weekDates = buildSevenDayWindow(options?.startDate);
  const windowStart = weekDates[0];
  const windowEnd = weekDates[weekDates.length - 1];
  const today = todayKey();

  const [profileResult, tasksResult, unscheduledResult, subjectsResult, allTasksResult] = await Promise.all([
    dbQuery<ProfilePlanRow>(
      `
        SELECT
          id::text,
          name,
          field_of_study,
          semester,
          daily_study_hours,
          preferred_study_time
        FROM profiles
        WHERE id = $1::uuid
        LIMIT 1
      `,
      [userId],
    ),
    dbQuery<TaskRow>(
      `
        SELECT
          id::text,
          title,
          subject_id::text,
          status,
          priority,
          difficulty,
          estimated_minutes,
          due_date::text,
          planned_for::text,
          order_in_day,
          completed_at::text,
          created_at::text
        FROM tasks
        WHERE user_id = $1::uuid
          AND planned_for BETWEEN $2::date AND $3::date
        ORDER BY planned_for ASC, order_in_day ASC NULLS LAST, created_at ASC
      `,
      [userId, windowStart, windowEnd],
    ),
    dbQuery<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM tasks
        WHERE user_id = $1::uuid
          AND status IN ('todo', 'doing')
          AND planned_for IS NULL
      `,
      [userId],
    ),
    dbQuery<{ id: string; name: string }>(
      `
        SELECT id::text, name
        FROM subjects
        WHERE user_id = $1::uuid
        ORDER BY created_at ASC
      `,
      [userId],
    ),
    dbQuery<TaskRow>(
      `
        SELECT
          id::text,
          title,
          subject_id::text,
          status,
          priority,
          difficulty,
          estimated_minutes,
          due_date::text,
          planned_for::text,
          order_in_day,
          completed_at::text,
          created_at::text
        FROM tasks
        WHERE user_id = $1::uuid
        ORDER BY created_at DESC
        LIMIT 80
      `,
      [userId],
    ),
  ]);

  const profile = profileResult.rows[0] ?? null;
  const dailyStudyHours = clamp(Number(profile?.daily_study_hours ?? 3), 1, 12);
  const capacityMinutes = dailyStudyHours * 60;
  const subjectNameById = new Map(subjectsResult.rows.map((row) => [row.id, row.name]));
  const normalizedTasks = tasksResult.rows.map((row) => {
    const task = normalizeTaskRow(row);
    return {
      ...task,
      subjectName: task.subjectId ? subjectNameById.get(task.subjectId) ?? "General" : "General",
    };
  });
  const allTasks = allTasksResult.rows.map((row) => {
    const task = normalizeTaskRow(row);
    return {
      ...task,
      subjectName: task.subjectId ? subjectNameById.get(task.subjectId) ?? "General" : "General",
    };
  });

  const tasksByDate = weekDates.map((date) => {
    const rawDayTasks = normalizedTasks.filter((task) => task.plannedFor === date);
    const scheduledMinutes = rawDayTasks
      .filter((task) => task.status === "todo" || task.status === "doing")
      .reduce((sum, task) => sum + task.estimatedMinutes, 0);

    const baseDay = {
      date,
      capacityMinutes,
      scheduledMinutes,
      remainingMinutes: Math.max(0, capacityMinutes - scheduledMinutes),
      tasks: [] as PlannerTask[],
    };

    const dayTasks = rawDayTasks.map((task) => ({
      ...task,
      reasons: buildSchedulingReasons(task, baseDay, today),
    }));

    return {
      date,
      capacityMinutes,
      scheduledMinutes,
      remainingMinutes: Math.max(0, capacityMinutes - scheduledMinutes),
      tasks: dayTasks,
    };
  });

  const totalScheduled = tasksByDate.reduce((sum, day) => sum + day.tasks.length, 0);
  const totalCompleted = normalizedTasks.filter((task) => task.status === "done").length;
  const totalPending = normalizedTasks.filter(
    (task) => task.status === "todo" || task.status === "doing",
  ).length;
  const totalSkipped = normalizedTasks.filter((task) => task.status === "skipped").length;
  const unscheduledPending = Number(unscheduledResult.rows[0]?.count ?? "0");
  const overdue = allTasks
    .filter(
      (task) =>
        (task.status === "todo" || task.status === "doing") &&
        ((task.dueDate && task.dueDate < today) || (task.plannedFor && task.plannedFor < today)),
    )
    .slice(0, 5);
  const dueSoon = allTasks
    .filter(
      (task) =>
        (task.status === "todo" || task.status === "doing") &&
        task.dueDate != null &&
        daysBetween(today, task.dueDate) >= 0 &&
        daysBetween(today, task.dueDate) <= 3,
    )
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
    .slice(0, 5);
  const completed = allTasks
    .filter((task) => task.status === "done")
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
    .slice(0, 5);
  const recommendations = buildPlannerRecommendations(tasksByDate, allTasks, weekDates, today);

  return {
    weekDates,
    profile: {
      dailyStudyHours,
      preferredStudyTime: normalizePreferredStudyTime(profile?.preferred_study_time),
    },
    subjects: subjectsResult.rows.map((row) => ({ id: row.id, name: row.name })),
    tasksByDate,
    summary: {
      totalScheduled,
      totalCompleted,
      totalPending,
      totalSkipped,
      unscheduledPending,
    },
    groups: {
      overdue,
      dueSoon,
      completed,
    },
    recommendations,
  };
}

export async function createPlannerTaskForUser(
  userId: string,
  input: {
    title: string;
    priority: number;
    difficulty: PlannerDifficulty;
    estimatedMinutes: number;
    dueDate: string | null;
    plannedFor: string | null;
  },
): Promise<PlannerTask> {
  let orderInDay: number | null = null;
  if (input.plannedFor) {
    const orderRes = await dbQuery<{ next_order: string }>(
      `
        SELECT COALESCE(MAX(order_in_day), 0)::text AS next_order
        FROM tasks
        WHERE user_id = $1::uuid
          AND planned_for = $2::date
      `,
      [userId, input.plannedFor],
    );
    orderInDay = Number(orderRes.rows[0]?.next_order ?? "0") + 1;
  }

  const result = await dbQuery<TaskRow>(
    `
      INSERT INTO tasks (
        user_id,
        title,
        status,
        priority,
        difficulty,
        estimated_minutes,
        due_date,
        planned_for,
        order_in_day,
        created_at,
        updated_at
      )
      VALUES (
        $1::uuid,
        $2,
        'todo',
        $3,
        $4,
        $5,
        $6::date,
        $7::date,
        $8,
        NOW(),
        NOW()
      )
      RETURNING
        id::text,
        title,
        subject_id::text,
        status,
        priority,
        difficulty,
        estimated_minutes,
        due_date::text,
        planned_for::text,
        order_in_day,
        completed_at::text,
        created_at::text
    `,
    [
      userId,
      input.title,
      clamp(input.priority, 1, 5),
      input.difficulty,
      clamp(input.estimatedMinutes, 15, 240),
      input.dueDate,
      input.plannedFor,
      orderInDay,
    ],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("Could not create task.");
  }

  return normalizeTaskRow(row);
}

export async function updatePlannerTaskForUser(
  userId: string,
  taskId: string,
  patch: {
    status?: PlannerStatus;
    plannedFor?: string | null;
    priority?: number;
    difficulty?: PlannerDifficulty;
    estimatedMinutes?: number;
    dueDate?: string | null;
  },
): Promise<PlannerTask> {
  const assignments: string[] = [];
  const values: Array<string | number | null> = [];
  let valueIndex = 1;
  let plannedOrderInDay: number | null | undefined;

  if (patch.status) {
    assignments.push(`status = $${valueIndex}`);
    values.push(patch.status);
    valueIndex += 1;

    if (patch.status === "done") {
      assignments.push(`completed_at = NOW()`);
    } else {
      assignments.push(`completed_at = NULL`);
    }
  }

  if (patch.plannedFor !== undefined) {
    assignments.push(`planned_for = $${valueIndex}::date`);
    values.push(patch.plannedFor);
    valueIndex += 1;

    if (patch.plannedFor == null) {
      plannedOrderInDay = null;
    } else {
      const orderRes = await dbQuery<{ next_order: string }>(
        `
          SELECT COALESCE(MAX(order_in_day), 0)::text AS next_order
          FROM tasks
          WHERE user_id = $1::uuid
            AND planned_for = $2::date
            AND id <> $3::uuid
        `,
        [userId, patch.plannedFor, taskId],
      );
      plannedOrderInDay = Number(orderRes.rows[0]?.next_order ?? "0") + 1;
    }

    assignments.push(`order_in_day = $${valueIndex}`);
    values.push(plannedOrderInDay);
    valueIndex += 1;
  }

  if (patch.priority !== undefined) {
    assignments.push(`priority = $${valueIndex}`);
    values.push(clamp(patch.priority, 1, 5));
    valueIndex += 1;
  }

  if (patch.difficulty !== undefined) {
    assignments.push(`difficulty = $${valueIndex}`);
    values.push(patch.difficulty);
    valueIndex += 1;
  }

  if (patch.estimatedMinutes !== undefined) {
    assignments.push(`estimated_minutes = $${valueIndex}`);
    values.push(clamp(patch.estimatedMinutes, 15, 240));
    valueIndex += 1;
  }

  if (patch.dueDate !== undefined) {
    assignments.push(`due_date = $${valueIndex}::date`);
    values.push(patch.dueDate);
    valueIndex += 1;
  }

  assignments.push("updated_at = NOW()");

  if (assignments.length === 1) {
    const existing = await dbQuery<TaskRow>(
      `
        SELECT
          id::text,
          title,
          subject_id::text,
          status,
          priority,
          difficulty,
          estimated_minutes,
          due_date::text,
          planned_for::text,
          order_in_day,
          completed_at::text,
          created_at::text
        FROM tasks
        WHERE id = $1::uuid
          AND user_id = $2::uuid
        LIMIT 1
      `,
      [taskId, userId],
    );
    const row = existing.rows[0];
    if (!row) {
      throw new Error("Task not found.");
    }
    return normalizeTaskRow(row);
  }

  const result = await dbQuery<TaskRow>(
    `
      UPDATE tasks
      SET ${assignments.join(", ")}
      WHERE id = $${valueIndex}::uuid
        AND user_id = $${valueIndex + 1}::uuid
      RETURNING
        id::text,
        title,
        subject_id::text,
        status,
        priority,
        difficulty,
        estimated_minutes,
        due_date::text,
        planned_for::text,
        order_in_day,
        completed_at::text,
        created_at::text
    `,
    [...values, taskId, userId],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("Task not found.");
  }

  return normalizeTaskRow(row);
}

function energyFromDifficulty(difficulty: PlannerDifficulty): "light" | "deep" {
  return difficulty === "hard" ? "deep" : "light";
}

function getCurrentStreak(doneDateKeys: string[], todayDateKey: string): number {
  const doneSet = new Set(doneDateKeys.filter((date) => date <= todayDateKey));
  let streak = 0;
  let cursor = todayDateKey;

  while (doneSet.has(cursor)) {
    streak += 1;
    cursor = toDateKey(addDays(fromDateKey(cursor), -1));
  }

  return streak;
}

export async function getDashboardSmartPayload(userId: string): Promise<{
  user: {
    id: string;
    name: string;
    fieldOfStudy: string | null;
    degree: string | null;
    semester: string;
  };
  todayFocus: Array<{
    id: string;
    title: string;
    subject: string;
    energy: string;
    minutes: number;
  }>;
  energySuggestion: {
    level: string;
    message: string;
    recommendedWindow: string;
  };
  quickStart: {
    focusTimerMinutes: number;
    findPeerPath: string;
  };
  upcoming: Array<{
    id: string;
    label: string;
    subject: string;
    date?: string;
  }>;
  behindSchedule: {
    active: boolean;
    message: string;
  };
  weeklySnapshot: {
    completed: number;
    planned: number;
    completionRate: number;
    peerSessions: number;
    streak: number;
  };
  gamification: {
    xp: number;
    level: number;
    xpIntoLevel: number;
    xpToNextLevel: number;
    progressPercent: number;
  };
  nextMilestone: Awaited<ReturnType<typeof getNextMilestone>>;
  badges: Awaited<ReturnType<typeof getUserBadges>>;
  momentum: {
    summary: string;
    streakLabel: string;
    peerSessions: number;
  };
  deadlineRisk: {
    level: "low" | "medium" | "high";
    label: string;
    count: number;
    description: string;
  };
  subjectPulse: {
    bestSubject: string;
    bestMinutes: number;
    needsAttention: string;
    needsAttentionReason: string;
  };
  recentActivity: Array<{
    id: string;
    label: string;
    detail: string;
    atLabel: string;
    tone: "default" | "success" | "warning";
  }>;
  welcome: {
    show: boolean;
    sections: Array<{
      title: string;
      description: string;
      ctaLabel: string;
      ctaHref: string;
    }>;
  };
}> {
  const today = todayKey();
  const weekDates = buildSevenDayWindow();
  const weekEnd = weekDates[weekDates.length - 1];

  const [
    profileRes,
    todayRes,
    upcomingRes,
    weeklyRes,
    doneDaysRes,
    overdueRes,
    statsRes,
    subjectsRes,
    recentSessionsRes,
    recentDoneTasksRes,
    peerSessionsRes,
    activeMatchRes,
    allTasksRes,
    badges,
    nextMilestone,
  ] = await Promise.all([
    dbQuery<ProfilePlanRow>(
      `
        SELECT
          id::text,
          COALESCE(NULLIF(TRIM(full_name), ''), NULLIF(TRIM(name), ''), 'Student') AS name,
          field_of_study,
          semester,
          daily_study_hours,
          preferred_study_time
        FROM profiles
        WHERE id = $1::uuid
        LIMIT 1
      `,
      [userId],
    ),
    dbQuery<TaskRow>(
      `
        SELECT
          id::text,
          title,
          subject_id::text,
          status,
          priority,
          difficulty,
          estimated_minutes,
          due_date::text,
          planned_for::text,
          order_in_day,
          completed_at::text,
          created_at::text
        FROM tasks
        WHERE user_id = $1::uuid
          AND planned_for = $2::date
          AND status IN ('todo', 'doing')
        ORDER BY order_in_day ASC NULLS LAST, created_at ASC
      `,
      [userId, today],
    ),
    dbQuery<TaskRow>(
      `
        SELECT
          id::text,
          title,
          subject_id::text,
          status,
          priority,
          difficulty,
          estimated_minutes,
          due_date::text,
          planned_for::text,
          order_in_day,
          completed_at::text,
          created_at::text
        FROM tasks
        WHERE user_id = $1::uuid
          AND status IN ('todo', 'doing')
          AND due_date IS NOT NULL
          AND due_date >= $2::date
        ORDER BY due_date ASC, priority DESC, created_at ASC
        LIMIT 6
      `,
      [userId, today],
    ),
    dbQuery<{ planned: string; completed: string }>(
      `
        SELECT
          COUNT(*) FILTER (
            WHERE planned_for BETWEEN $2::date AND $3::date
          )::text AS planned,
          COUNT(*) FILTER (
            WHERE planned_for BETWEEN $2::date AND $3::date
              AND status = 'done'
          )::text AS completed
        FROM tasks
        WHERE user_id = $1::uuid
      `,
      [userId, today, weekEnd],
    ),
    dbQuery<{ planned_for: string }>(
      `
        SELECT DISTINCT planned_for::text
        FROM tasks
        WHERE user_id = $1::uuid
          AND status = 'done'
          AND planned_for IS NOT NULL
      `,
      [userId],
    ),
    dbQuery<{ overdue: string }>(
      `
        SELECT COUNT(*)::text AS overdue
        FROM tasks
        WHERE user_id = $1::uuid
          AND status IN ('todo', 'doing')
          AND planned_for < $2::date
      `,
      [userId, today],
    ),
    dbQuery<{ xp: string; level: string }>(
      `
        SELECT
          COALESCE(xp, 0)::text AS xp,
          COALESCE(level, 1)::text AS level
        FROM user_stats
        WHERE user_id = $1::uuid
        LIMIT 1
      `,
      [userId],
    ),
    dbQuery<{ id: string; name: string }>(
      `
        SELECT id::text, name
        FROM subjects
        WHERE user_id = $1::uuid
      `,
      [userId],
    ),
    dbQuery<{ id: string; duration_minutes: number; started_at: string; subject_id: string | null }>(
      `
        SELECT id::text, duration_minutes, started_at::text, subject_id::text
        FROM study_sessions
        WHERE user_id = $1::uuid
        ORDER BY started_at DESC NULLS LAST, created_at DESC
        LIMIT 4
      `,
      [userId],
    ),
    dbQuery<{ id: string; title: string; completed_at: string | null }>(
      `
        SELECT id::text, title, completed_at::text
        FROM tasks
        WHERE user_id = $1::uuid
          AND status = 'done'
        ORDER BY completed_at DESC NULLS LAST, updated_at DESC
        LIMIT 4
      `,
      [userId],
    ),
    dbQuery<{ id: string; scheduled_at: string; status: string; peer_name: string | null }>(
      `
        SELECT
          s.id::text,
          s.scheduled_at::text,
          s.status,
          COALESCE(NULLIF(TRIM(p.full_name), ''), NULLIF(TRIM(p.name), ''), 'Peer') AS peer_name
        FROM peer_sessions s
        JOIN peer_matches m ON m.id = s.match_id
        JOIN profiles p ON p.id = CASE WHEN m.user_a = $1::uuid THEN m.user_b ELSE m.user_a END
        WHERE (m.user_a = $1::uuid OR m.user_b = $1::uuid)
        ORDER BY s.scheduled_at DESC
        LIMIT 4
      `,
      [userId],
    ),
    dbQuery<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM peer_matches
        WHERE (user_a = $1::uuid OR user_b = $1::uuid)
          AND status = 'active'
      `,
      [userId],
    ),
    dbQuery<TaskRow>(
      `
        SELECT
          id::text,
          title,
          subject_id::text,
          status,
          priority,
          difficulty,
          estimated_minutes,
          due_date::text,
          planned_for::text,
          order_in_day,
          completed_at::text,
          created_at::text
        FROM tasks
        WHERE user_id = $1::uuid
        ORDER BY created_at DESC
        LIMIT 80
      `,
      [userId],
    ),
    getUserBadges(userId),
    getNextMilestone(userId),
  ]);

  const profile = profileRes.rows[0];
  if (!profile) {
    throw new Error("Profile not found.");
  }
  const subjectNameById = new Map(subjectsRes.rows.map((row) => [row.id, row.name]));

  const preferred = normalizePreferredStudyTime(profile.preferred_study_time);
  const energySuggestion =
    preferred === "morning"
      ? {
          level: "deep",
          message: "Morning preference detected. Place hard tasks in your first study block.",
          recommendedWindow: "08:00 - 10:00",
        }
      : preferred === "afternoon"
        ? {
            level: "light",
            message: "Afternoon preference detected. Start with moderate tasks and ramp up.",
            recommendedWindow: "14:00 - 16:00",
          }
        : {
            level: "deep",
            message: "Evening preference detected. Reserve distraction-free time for hard topics.",
            recommendedWindow: "19:00 - 21:00",
          };

  const todayFocus = todayRes.rows.map((row) => {
    const task = normalizeTaskRow(row);
    return {
      id: task.id,
      title: task.title,
      subject: task.subjectId ? subjectNameById.get(task.subjectId) ?? "General" : "General",
      energy: energyFromDifficulty(task.difficulty),
      minutes: task.estimatedMinutes,
    };
  });

  const upcoming = upcomingRes.rows.map((row) => {
    const task = normalizeTaskRow(row);
    return {
      id: task.id,
      label: task.title,
      subject: `${task.subjectId ? subjectNameById.get(task.subjectId) ?? "General" : "General"} | ${task.difficulty} | P${task.priority}`,
      date: task.dueDate ?? undefined,
    };
  });

  const allTasks = allTasksRes.rows.map((row) => normalizeTaskRow(row));
  const recentActivity = [
    ...recentDoneTasksRes.rows.map((row) => ({
      id: `task-${row.id}`,
      label: "Task completed",
      detail: row.title,
      atLabel: row.completed_at ? new Date(row.completed_at).toLocaleString() : "recently",
      sortAt: row.completed_at ?? "",
      tone: "success" as const,
    })),
    ...recentSessionsRes.rows.map((row) => ({
      id: `session-${row.id}`,
      label: "Focus session logged",
      detail: `${row.duration_minutes} minutes on ${row.subject_id ? subjectNameById.get(row.subject_id) ?? "General" : "General"}`,
      atLabel: row.started_at ? new Date(row.started_at).toLocaleString() : "recently",
      sortAt: row.started_at ?? "",
      tone: "default" as const,
    })),
    ...peerSessionsRes.rows.map((row) => ({
      id: `peer-${row.id}`,
      label: row.status === "scheduled" ? "Peer session scheduled" : "Peer session activity",
      detail: `Session with ${row.peer_name ?? "Peer"}`,
      atLabel: new Date(row.scheduled_at).toLocaleString(),
      sortAt: row.scheduled_at,
      tone: row.status === "scheduled" ? ("warning" as const) : ("default" as const),
    })),
  ]
    .sort((a, b) => b.sortAt.localeCompare(a.sortAt))
    .slice(0, 6);

  const subjectMetrics = new Map<
    string,
    { name: string; minutes: number; totalTasks: number; completedTasks: number }
  >();
  for (const task of allTasks) {
    const subjectKey = task.subjectId ?? "__general__";
    const current = subjectMetrics.get(subjectKey) ?? {
      name: task.subjectId ? subjectNameById.get(task.subjectId) ?? "General" : "General",
      minutes: 0,
      totalTasks: 0,
      completedTasks: 0,
    };
    current.totalTasks += 1;
    if (task.status === "done") {
      current.completedTasks += 1;
    }
    subjectMetrics.set(subjectKey, current);
  }
  for (const row of recentSessionsRes.rows) {
    const subjectKey = row.subject_id ?? "__general__";
    const current = subjectMetrics.get(subjectKey) ?? {
      name: row.subject_id ? subjectNameById.get(row.subject_id) ?? "General" : "General",
      minutes: 0,
      totalTasks: 0,
      completedTasks: 0,
    };
    current.minutes += Number(row.duration_minutes ?? 0);
    subjectMetrics.set(subjectKey, current);
  }

  const rankedSubjects = [...subjectMetrics.values()].sort((a, b) => {
    const aCompletion = a.completedTasks / Math.max(a.totalTasks, 1);
    const bCompletion = b.completedTasks / Math.max(b.totalTasks, 1);
    if (b.minutes !== a.minutes) {
      return b.minutes - a.minutes;
    }
    return bCompletion - aCompletion;
  });
  const bestSubject = rankedSubjects[0] ?? {
    name: "General",
    minutes: 0,
    totalTasks: 0,
    completedTasks: 0,
  };
  const needsAttention =
    [...subjectMetrics.values()]
      .filter((subject) => subject.totalTasks > 0)
      .sort((a, b) => {
        const aCompletion = a.completedTasks / Math.max(a.totalTasks, 1);
        const bCompletion = b.completedTasks / Math.max(b.totalTasks, 1);
        if (aCompletion !== bCompletion) {
          return aCompletion - bCompletion;
        }
        return b.totalTasks - a.totalTasks;
      })[0] ?? bestSubject;

  const planned = Number(weeklyRes.rows[0]?.planned ?? "0");
  const completed = Number(weeklyRes.rows[0]?.completed ?? "0");
  const overdue = Number(overdueRes.rows[0]?.overdue ?? "0");
  const activeMatches = Number(activeMatchRes.rows[0]?.count ?? "0");
  const peerSessions = peerSessionsRes.rows.filter((row) => row.status === "scheduled" || row.status === "completed").length;
  const xp = Math.max(0, Number(statsRes.rows[0]?.xp ?? "0"));
  const level = Math.max(1, Number(statsRes.rows[0]?.level ?? "1"));
  const xpIntoLevel = xp % 200;
  const xpToNextLevel = 200 - xpIntoLevel;
  const progressPercent = Math.max(0, Math.min(100, Math.round((xpIntoLevel / 200) * 100)));
  const streak = getCurrentStreak(
    doneDaysRes.rows.map((row) => row.planned_for),
    today,
  );

  return {
    user: {
      id: profile.id,
      name: profile.name ?? "Student",
      fieldOfStudy: profile.field_of_study,
      degree: profile.field_of_study,
      semester: profile.semester ? `Semester ${profile.semester}` : "Semester not set",
    },
    todayFocus,
    energySuggestion,
    quickStart: {
      focusTimerMinutes: 50,
      findPeerPath: "/peer-exchange",
    },
    upcoming,
    behindSchedule:
      overdue > 0
        ? {
            active: true,
            message:
              "Some tasks slipped into past dates. Rebalance to pull them into this week.",
          }
        : {
            active: false,
            message: "Schedule is stable. Keep moving through today's plan.",
          },
    weeklySnapshot: {
      completed,
      planned,
      completionRate: planned === 0 ? 0 : Math.round((completed / planned) * 100),
      peerSessions,
      streak,
    },
    gamification: {
      xp,
      level,
      xpIntoLevel,
      xpToNextLevel,
      progressPercent,
    },
    nextMilestone,
    badges: badges.slice(0, 6),
    momentum: {
      summary:
        completed >= planned && planned > 0
          ? "You are holding a steady pace this week."
          : planned === 0
            ? "This week is still open. Add structure to create momentum."
            : `${completed} of ${planned} planned tasks are already moving forward.`,
      streakLabel:
        streak > 0 ? `${streak}-day streak active` : "A fresh streak can start today",
      peerSessions: activeMatches,
    },
    deadlineRisk: {
      level: overdue >= 2 ? "high" : overdue === 1 || upcoming.length >= 3 ? "medium" : "low",
      label:
        overdue >= 2
          ? "Deadline pressure is rising"
          : overdue === 1 || upcoming.length >= 3
            ? "A few deadlines need attention"
            : "Deadline load is calm",
      count: overdue + upcoming.length,
      description:
        overdue > 0
          ? "Move one low-priority task and protect time for the nearest due item."
          : "Keep current pacing and close the highest-priority task first.",
    },
    subjectPulse: {
      bestSubject: bestSubject.name,
      bestMinutes: bestSubject.minutes,
      needsAttention: needsAttention.name,
      needsAttentionReason:
        needsAttention.totalTasks > 0
          ? `${needsAttention.completedTasks}/${needsAttention.totalTasks} tasks completed so far.`
          : "This subject has not had enough attention yet.",
    },
    recentActivity: recentActivity.map((item) => ({
      id: item.id,
      label: item.label,
      detail: item.detail,
      atLabel: item.atLabel,
      tone: item.tone,
    })),
    welcome: {
      show: allTasks.length < 2 && recentSessionsRes.rows.length === 0,
      sections: [
        {
          title: "Planner",
          description: "Build a realistic week with priority, effort, and capacity-aware scheduling.",
          ctaLabel: "Create your first task",
          ctaHref: "/planner",
        },
        {
          title: "Peer Exchange",
          description: "Find a relevant peer when a topic feels heavy or unclear.",
          ctaLabel: "Find your first peer",
          ctaHref: "/peer-exchange",
        },
        {
          title: "Insights",
          description: "Review your patterns once activity starts building up.",
          ctaLabel: "View insights",
          ctaHref: "/insights",
        },
        {
          title: "Study Wrapped",
          description: "Turn steady work into a story worth revisiting at the end of the semester.",
          ctaLabel: "See wrapped",
          ctaHref: "/study-wrapped",
        },
      ],
    },
  };
}

export function isValidPlannerDifficulty(value: string): value is PlannerDifficulty {
  return ALLOWED_DIFFICULTIES.includes(value as PlannerDifficulty);
}

export function isValidPlannerStatus(value: string): value is PlannerStatus {
  return ALLOWED_STATUSES.includes(value as PlannerStatus);
}
