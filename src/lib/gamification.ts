import type { PoolClient } from "pg";

import { dbQuery, withDbTransaction } from "@/lib/db";

const XP_PER_LEVEL = 200;
const TASK_COMPLETION_XP = 10;
const DAILY_BONUS_XP = 20;
const WEEKLY_PLANNER_TARGET = 5;
const TASK_FINISHER_TARGET = 10;
const DEEP_WORK_STARTER_TARGET = 3;

type UserStatsRow = {
  xp: number;
  level: number;
  total_minutes: number;
  current_streak: number;
  best_streak: number;
};

type StudyDayRow = {
  day_key: string;
  minutes: number;
};

type UserBadgeRow = {
  code: string;
  name: string;
  description: string | null;
  earned_at: string;
};

type LeaderboardRow = {
  user_id: string;
  full_name: string;
  semester: number | null;
  xp: number;
  level: number;
  total_minutes: number;
  weekly_score?: number;
};

export type GamificationSnapshot = {
  xp: number;
  level: number;
  totalMinutes: number;
  currentStreak: number;
  bestStreak: number;
  xpIntoLevel: number;
  xpToNextLevel: number;
  progressPercent: number;
};

export type StreakSummary = {
  currentStreak: number;
  longestStreak: number;
};

export type MilestoneProgress = {
  code: string;
  title: string;
  description: string;
  current: number;
  target: number;
  remaining: number;
  progressPercent: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toUtcDateKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function fromUtcDateKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

function addUtcDays(date: Date, days: number): Date {
  const clone = new Date(date.getTime());
  clone.setUTCDate(clone.getUTCDate() + days);
  return clone;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function startOfWeekMondayUtc(date: Date): Date {
  const dayStart = startOfUtcDay(date);
  const weekday = dayStart.getUTCDay();
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  return addUtcDays(dayStart, offsetToMonday);
}

function asSnapshot(row: UserStatsRow): GamificationSnapshot {
  const xp = Math.max(0, Number(row.xp ?? 0));
  const level = Math.max(1, Number(row.level ?? Math.floor(xp / XP_PER_LEVEL) + 1));
  const totalMinutes = Math.max(0, Number(row.total_minutes ?? 0));
  const currentStreak = Math.max(0, Number(row.current_streak ?? 0));
  const bestStreak = Math.max(0, Number(row.best_streak ?? 0));
  const xpIntoLevel = xp % XP_PER_LEVEL;
  const xpToNextLevel = XP_PER_LEVEL - xpIntoLevel;
  const progressPercent = clamp(Math.round((xpIntoLevel / XP_PER_LEVEL) * 100), 0, 100);

  return {
    xp,
    level,
    totalMinutes,
    currentStreak,
    bestStreak,
    xpIntoLevel,
    xpToNextLevel,
    progressPercent,
  };
}

async function ensureUserStats(client: PoolClient, userId: string) {
  await client.query(
    `
      INSERT INTO user_stats (user_id, xp, level, total_minutes, best_streak, updated_at)
      VALUES ($1::uuid, 0, 1, 0, 0, NOW())
      ON CONFLICT (user_id) DO NOTHING
    `,
    [userId],
  );
}

async function getUserStatsRow(client: PoolClient, userId: string): Promise<UserStatsRow> {
  await ensureUserStats(client, userId);
  const result = await client.query<UserStatsRow>(
    `
      SELECT
        COALESCE(xp, 0)::int AS xp,
        COALESCE(level, 1)::int AS level,
        COALESCE(total_minutes, 0)::int AS total_minutes,
        COALESCE(current_streak, 0)::int AS current_streak,
        COALESCE(best_streak, 0)::int AS best_streak
      FROM user_stats
      WHERE user_id = $1::uuid
      LIMIT 1
    `,
    [userId],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("User stats row not found.");
  }
  return row;
}

async function applyXp(client: PoolClient, userId: string, xpIncrease: number): Promise<UserStatsRow> {
  await ensureUserStats(client, userId);

  const increment = Math.floor(Number(xpIncrease) || 0);
  if (increment === 0) {
    return getUserStatsRow(client, userId);
  }

  const result = await client.query<UserStatsRow>(
    `
      UPDATE user_stats
      SET
        xp = GREATEST(0, COALESCE(xp, 0) + $2::int),
        level = (FLOOR((GREATEST(0, COALESCE(xp, 0) + $2::int)::numeric) / ${XP_PER_LEVEL}) + 1)::int,
        updated_at = NOW()
      WHERE user_id = $1::uuid
      RETURNING
        COALESCE(xp, 0)::int AS xp,
        COALESCE(level, 1)::int AS level,
        COALESCE(total_minutes, 0)::int AS total_minutes,
        COALESCE(current_streak, 0)::int AS current_streak,
        COALESCE(best_streak, 0)::int AS best_streak
    `,
    [userId, increment],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("Could not update XP.");
  }
  return row;
}

async function awardBadgeInTransaction(
  client: PoolClient,
  userId: string,
  badgeCode: string,
): Promise<boolean> {
  const badgeRes = await client.query<{ id: string; xp_reward: number }>(
    `
      SELECT id::text, COALESCE(xp_reward, 0)::int AS xp_reward
      FROM badges
      WHERE code = $1
      LIMIT 1
    `,
    [badgeCode],
  );
  const badge = badgeRes.rows[0];
  if (!badge) {
    return false;
  }

  const insertRes = await client.query<{ badge_id: string }>(
    `
      INSERT INTO user_badges (user_id, badge_id, earned_at)
      VALUES ($1::uuid, $2::uuid, NOW())
      ON CONFLICT (user_id, badge_id) DO NOTHING
      RETURNING badge_id::text
    `,
    [userId, badge.id],
  );

  const awarded = Boolean(insertRes.rows[0]);
  if (awarded && badge.xp_reward > 0) {
    await applyXp(client, userId, badge.xp_reward);
  }

  return awarded;
}

async function getStudyDayTotals(client: PoolClient, userId: string): Promise<StudyDayRow[]> {
  const result = await client.query<StudyDayRow>(
    `
      SELECT
        (DATE_TRUNC('day', COALESCE(started_at, created_at) AT TIME ZONE 'UTC'))::date::text AS day_key,
        COALESCE(SUM(duration_minutes), 0)::int AS minutes
      FROM study_sessions
      WHERE user_id = $1::uuid
      GROUP BY day_key
      ORDER BY day_key DESC
    `,
    [userId],
  );
  return result.rows;
}

function hasComebackPattern(dayTotals: StudyDayRow[], referenceDate: Date): boolean {
  const qualifyingDays = dayTotals
    .filter((row) => Number(row.minutes ?? 0) >= 30)
    .map((row) => row.day_key)
    .sort((a, b) => a.localeCompare(b));

  const todayKey = toUtcDateKey(referenceDate);
  if (!qualifyingDays.includes(todayKey)) {
    return false;
  }

  const currentIndex = qualifyingDays.lastIndexOf(todayKey);
  if (currentIndex <= 0) {
    return false;
  }

  const previousQualifyingDay = qualifyingDays[currentIndex - 1];
  const gapDays = Math.round(
    (fromUtcDateKey(todayKey).getTime() - fromUtcDateKey(previousQualifyingDay).getTime()) /
      (24 * 60 * 60 * 1000),
  );

  return gapDays >= 4;
}

function calculateStreaks(dayTotals: StudyDayRow[], referenceDate: Date): StreakSummary {
  const qualifyingDays = new Set(
    dayTotals.filter((row) => Number(row.minutes ?? 0) >= 30).map((row) => row.day_key),
  );

  let currentStreak = 0;
  let cursor = fromUtcDateKey(toUtcDateKey(referenceDate));
  while (qualifyingDays.has(toUtcDateKey(cursor))) {
    currentStreak += 1;
    cursor = addUtcDays(cursor, -1);
  }

  const sortedDays = [...qualifyingDays].sort((a, b) => a.localeCompare(b));
  let longestStreak = 0;
  let running = 0;
  let previous: string | null = null;

  for (const day of sortedDays) {
    if (!previous) {
      running = 1;
    } else {
      const expected = toUtcDateKey(addUtcDays(fromUtcDateKey(previous), 1));
      running = day === expected ? running + 1 : 1;
    }
    longestStreak = Math.max(longestStreak, running);
    previous = day;
  }

  return { currentStreak, longestStreak };
}

async function applyStreakEffects(
  client: PoolClient,
  userId: string,
  referenceDate: Date,
): Promise<StreakSummary> {
  const totals = await getStudyDayTotals(client, userId);
  const streaks = calculateStreaks(totals, referenceDate);

  await client.query(
    `
      UPDATE user_stats
      SET
        current_streak = $2::int,
        best_streak = GREATEST(COALESCE(best_streak, 0), $3::int),
        updated_at = NOW()
      WHERE user_id = $1::uuid
    `,
    [userId, streaks.currentStreak, streaks.longestStreak],
  );

  if (streaks.currentStreak >= 3) {
    await awardBadgeInTransaction(client, userId, "STREAK_3");
  }
  if (streaks.currentStreak >= 7) {
    await awardBadgeInTransaction(client, userId, "STREAK_7");
  }
  if (streaks.currentStreak === 1 && hasComebackPattern(totals, referenceDate)) {
    await awardBadgeInTransaction(client, userId, "COMEBACK_STUDENT");
  }

  return streaks;
}

export async function updateXP(userId: string, xpIncrease: number): Promise<GamificationSnapshot> {
  return withDbTransaction(async (client) => {
    const updated = await applyXp(client, userId, xpIncrease);
    return asSnapshot(updated);
  });
}

export async function awardBadge(userId: string, badgeCode: string): Promise<boolean> {
  return withDbTransaction((client) => awardBadgeInTransaction(client, userId, badgeCode));
}

export async function handleTaskCompletion(
  userId: string,
  taskId?: string,
): Promise<GamificationSnapshot> {
  return withDbTransaction(async (client) => {
    let shouldApplyCompletionXp = true;

    let completionTaskId: string | null = taskId ?? null;
    if (!completionTaskId) {
      const latestDoneTask = await client.query<{ id: string }>(
        `
          SELECT id::text
          FROM tasks
          WHERE user_id = $1::uuid
            AND status = 'done'
            AND completed_at IS NOT NULL
          ORDER BY completed_at DESC
          LIMIT 1
        `,
        [userId],
      );
      completionTaskId = latestDoneTask.rows[0]?.id ?? null;
    }

    if (completionTaskId) {
      const completionEvent = await client.query<{ id: string }>(
        `
          INSERT INTO user_xp_events (
            user_id,
            event_type,
            event_ref,
            event_date,
            metadata,
            created_at
          )
          VALUES (
            $1::uuid,
            'task_completion_xp',
            $2,
            CURRENT_DATE,
            jsonb_build_object('task_id', $2),
            NOW()
          )
          ON CONFLICT (user_id, event_type, event_ref) DO NOTHING
          RETURNING id::text
        `,
        [userId, completionTaskId],
      );

      shouldApplyCompletionXp = Boolean(completionEvent.rows[0]);
    }

    if (shouldApplyCompletionXp) {
      await applyXp(client, userId, TASK_COMPLETION_XP);
    }

    const completedTasksRes = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM tasks
        WHERE user_id = $1::uuid
          AND status = 'done'
      `,
      [userId],
    );
    const completedTasksCount = Number(completedTasksRes.rows[0]?.count ?? "0");

    if (completedTasksCount >= 1) {
      await awardBadgeInTransaction(client, userId, "FIRST_TASK");
    }
    if (completedTasksCount >= TASK_FINISHER_TARGET) {
      await awardBadgeInTransaction(client, userId, "TASK_FINISHER");
    }
    if (completedTasksCount >= 20) {
      await awardBadgeInTransaction(client, userId, "PLANNER_PRO");
    }

    const stats = await getUserStatsRow(client, userId);
    return asSnapshot(stats);
  });
}

export async function handleSessionLogged(
  userId: string,
  durationMinutes: number,
  sessionDate: Date = new Date(),
): Promise<{ stats: GamificationSnapshot; streak: StreakSummary; dailyBonusAwarded: boolean }> {
  return withDbTransaction(async (client) => {
    const normalizedDuration = clamp(Math.floor(Number(durationMinutes) || 0), 0, 24 * 60);

    if (normalizedDuration > 0) {
      await applyXp(client, userId, Math.floor(normalizedDuration / 5));
      await client.query(
        `
          UPDATE user_stats
          SET
            total_minutes = GREATEST(0, COALESCE(total_minutes, 0) + $2::int),
            updated_at = NOW()
          WHERE user_id = $1::uuid
        `,
        [userId, normalizedDuration],
      );
    }

    const sessionCountRes = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM study_sessions
        WHERE user_id = $1::uuid
      `,
      [userId],
    );
    if (Number(sessionCountRes.rows[0]?.count ?? "0") >= 1) {
      await awardBadgeInTransaction(client, userId, "FIRST_FOCUS");
    }

    const deepCountRes = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM study_sessions
        WHERE user_id = $1::uuid
          AND duration_minutes >= 50
      `,
      [userId],
    );
    if (Number(deepCountRes.rows[0]?.count ?? "0") >= DEEP_WORK_STARTER_TARGET) {
      await awardBadgeInTransaction(client, userId, "DEEP_WORK_STARTER");
    }
    if (Number(deepCountRes.rows[0]?.count ?? "0") >= 10) {
      await awardBadgeInTransaction(client, userId, "DEEP_WORKER");
    }

    const dayKey = toUtcDateKey(sessionDate);
    const dayStart = `${dayKey}T00:00:00.000Z`;
    const dayEnd = `${toUtcDateKey(addUtcDays(fromUtcDateKey(dayKey), 1))}T00:00:00.000Z`;

    const profileRes = await client.query<{ daily_study_hours: number | null }>(
      `
        SELECT COALESCE(daily_study_hours, 3)::int AS daily_study_hours
        FROM profiles
        WHERE id = $1::uuid
        LIMIT 1
      `,
      [userId],
    );
    const targetMinutes = Math.max(1, Number(profileRes.rows[0]?.daily_study_hours ?? 3)) * 60;

    const todayMinutesRes = await client.query<{ minutes: string }>(
      `
        SELECT COALESCE(SUM(duration_minutes), 0)::text AS minutes
        FROM study_sessions
        WHERE user_id = $1::uuid
          AND COALESCE(started_at, created_at) >= $2::timestamptz
          AND COALESCE(started_at, created_at) < $3::timestamptz
      `,
      [userId, dayStart, dayEnd],
    );
    const minutesToday = Number(todayMinutesRes.rows[0]?.minutes ?? "0");

    let dailyBonusAwarded = false;
    if (minutesToday >= targetMinutes) {
      const eventInsert = await client.query<{ id: string }>(
        `
          INSERT INTO user_xp_events (
            user_id,
            event_type,
            event_ref,
            event_date,
            metadata,
            created_at
          )
          VALUES (
            $1::uuid,
            'daily_bonus',
            $2,
            $2::date,
            jsonb_build_object('minutes', $3::int),
            NOW()
          )
          ON CONFLICT (user_id, event_type, event_ref) DO NOTHING
          RETURNING id::text
        `,
        [userId, dayKey, minutesToday],
      );

      if (eventInsert.rows[0]) {
        dailyBonusAwarded = true;
        await applyXp(client, userId, DAILY_BONUS_XP);
      }
    }

    const streak = await applyStreakEffects(client, userId, sessionDate);
    const stats = await getUserStatsRow(client, userId);

    return {
      stats: asSnapshot(stats),
      streak,
      dailyBonusAwarded,
    };
  });
}

export async function computeStreak(
  userId: string,
  referenceDate: Date = new Date(),
): Promise<StreakSummary> {
  return withDbTransaction((client) => applyStreakEffects(client, userId, referenceDate));
}

export async function syncPlannerMilestones(
  userId: string,
  referenceDate: Date = new Date(),
): Promise<void> {
  const weekStart = startOfWeekMondayUtc(referenceDate).toISOString().slice(0, 10);
  const weekEnd = addUtcDays(startOfWeekMondayUtc(referenceDate), 6).toISOString().slice(0, 10);

  await withDbTransaction(async (client) => {
    const plannedRes = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM tasks
        WHERE user_id = $1::uuid
          AND planned_for BETWEEN $2::date AND $3::date
      `,
      [userId, weekStart, weekEnd],
    );

    if (Number(plannedRes.rows[0]?.count ?? "0") >= WEEKLY_PLANNER_TARGET) {
      await awardBadgeInTransaction(client, userId, "WEEKLY_PLANNER");
    }
  });
}

export async function syncPeerMilestones(userId: string): Promise<void> {
  await withDbTransaction(async (client) => {
    const peerSessionRes = await client.query<{ count: string }>(
      `
        SELECT COUNT(*)::text AS count
        FROM peer_sessions s
        JOIN peer_matches m ON m.id = s.match_id
        WHERE (m.user_a = $1::uuid OR m.user_b = $1::uuid)
          AND s.status IN ('scheduled', 'completed')
      `,
      [userId],
    );

    if (Number(peerSessionRes.rows[0]?.count ?? "0") >= 1) {
      await awardBadgeInTransaction(client, userId, "HELPFUL_PEER");
    }
  });
}

export async function getUserGamificationStats(userId: string): Promise<GamificationSnapshot> {
  return withDbTransaction(async (client) => {
    const row = await getUserStatsRow(client, userId);
    return asSnapshot(row);
  });
}

export async function getUserBadges(userId: string): Promise<
  Array<{
    code: string;
    name: string;
    description: string | null;
    earnedAt: string;
  }>
> {
  const result = await dbQuery<UserBadgeRow>(
    `
      SELECT
        b.code,
        b.name,
        b.description,
        ub.earned_at::text
      FROM user_badges ub
      JOIN badges b ON b.id = ub.badge_id
      WHERE ub.user_id = $1::uuid
      ORDER BY ub.earned_at DESC
    `,
    [userId],
  );

  return result.rows.map((row) => ({
    code: row.code,
    name: row.name,
    description: row.description,
    earnedAt: row.earned_at,
  }));
}

export async function getNextMilestone(userId: string): Promise<MilestoneProgress | null> {
  const [badges, completedTasksRes, totalSessionsRes, deepSessionsRes, weekPlannedRes, peerRes, stats] =
    await Promise.all([
      getUserBadges(userId),
      dbQuery<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM tasks
          WHERE user_id = $1::uuid
            AND status = 'done'
        `,
        [userId],
      ),
      dbQuery<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM study_sessions
          WHERE user_id = $1::uuid
        `,
        [userId],
      ),
      dbQuery<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM study_sessions
          WHERE user_id = $1::uuid
            AND duration_minutes >= 50
        `,
        [userId],
      ),
      dbQuery<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM tasks
          WHERE user_id = $1::uuid
            AND planned_for BETWEEN $2::date AND $3::date
        `,
        [
          userId,
          startOfWeekMondayUtc(new Date()).toISOString().slice(0, 10),
          addUtcDays(startOfWeekMondayUtc(new Date()), 6).toISOString().slice(0, 10),
        ],
      ),
      dbQuery<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM peer_sessions s
          JOIN peer_matches m ON m.id = s.match_id
          WHERE (m.user_a = $1::uuid OR m.user_b = $1::uuid)
            AND s.status IN ('scheduled', 'completed')
        `,
        [userId],
      ),
      getUserGamificationStats(userId),
    ]);

  const earned = new Set(badges.map((badge) => badge.code));
  const completedTasks = Number(completedTasksRes.rows[0]?.count ?? "0");
  const totalSessions = Number(totalSessionsRes.rows[0]?.count ?? "0");
  const deepSessions = Number(deepSessionsRes.rows[0]?.count ?? "0");
  const weekPlanned = Number(weekPlannedRes.rows[0]?.count ?? "0");
  const peerSessions = Number(peerRes.rows[0]?.count ?? "0");

  const candidates: Array<MilestoneProgress & { code: string }> = [
    {
      code: "FIRST_FOCUS",
      title: "First Focus Session",
      description: "Log your first study session to start your momentum.",
      current: totalSessions,
      target: 1,
      remaining: Math.max(0, 1 - totalSessions),
      progressPercent: clamp(Math.round((Math.min(totalSessions, 1) / 1) * 100), 0, 100),
    },
    {
      code: "DEEP_WORK_STARTER",
      title: "Deep Work Starter",
      description: "Complete 3 deep work sessions of 50+ minutes.",
      current: deepSessions,
      target: DEEP_WORK_STARTER_TARGET,
      remaining: Math.max(0, DEEP_WORK_STARTER_TARGET - deepSessions),
      progressPercent: clamp(
        Math.round((Math.min(deepSessions, DEEP_WORK_STARTER_TARGET) / DEEP_WORK_STARTER_TARGET) * 100),
        0,
        100,
      ),
    },
    {
      code: "TASK_FINISHER",
      title: "Task Finisher",
      description: "Complete 10 tasks to prove consistency.",
      current: completedTasks,
      target: TASK_FINISHER_TARGET,
      remaining: Math.max(0, TASK_FINISHER_TARGET - completedTasks),
      progressPercent: clamp(
        Math.round((Math.min(completedTasks, TASK_FINISHER_TARGET) / TASK_FINISHER_TARGET) * 100),
        0,
        100,
      ),
    },
    {
      code: "WEEKLY_PLANNER",
      title: "Weekly Planner",
      description: "Fill this week with at least 5 planned tasks.",
      current: weekPlanned,
      target: WEEKLY_PLANNER_TARGET,
      remaining: Math.max(0, WEEKLY_PLANNER_TARGET - weekPlanned),
      progressPercent: clamp(
        Math.round((Math.min(weekPlanned, WEEKLY_PLANNER_TARGET) / WEEKLY_PLANNER_TARGET) * 100),
        0,
        100,
      ),
    },
    {
      code: "STREAK_7",
      title: "7 Day Streak",
      description: "Hold a full week of study-day momentum.",
      current: stats.currentStreak,
      target: 7,
      remaining: Math.max(0, 7 - stats.currentStreak),
      progressPercent: clamp(Math.round((Math.min(stats.currentStreak, 7) / 7) * 100), 0, 100),
    },
    {
      code: "HELPFUL_PEER",
      title: "Helpful Peer",
      description: "Schedule at least one peer session.",
      current: peerSessions,
      target: 1,
      remaining: Math.max(0, 1 - peerSessions),
      progressPercent: clamp(Math.round((Math.min(peerSessions, 1) / 1) * 100), 0, 100),
    },
  ];

  return candidates.find((candidate) => !earned.has(candidate.code)) ?? null;
}

export async function getLeaderboardRows(
  options: { semester?: number; limit?: number; mode?: "all" | "weekly" } = {},
): Promise<
  Array<{
    rank: number;
    id: string;
    name: string;
    semester: number | null;
    xp: number;
    level: number;
    totalMinutes: number;
    weeklyScore: number;
  }>
> {
  const limit = clamp(Math.floor(options.limit ?? 50), 1, 100);
  const mode = options.mode === "weekly" ? "weekly" : "all";

  const params: Array<number> = [limit];
  let semesterClause = "";
  if (options.semester && Number.isInteger(options.semester) && options.semester > 0) {
    params.push(options.semester);
    semesterClause = `AND p.semester = $2::int`;
  }

  const result = await dbQuery<LeaderboardRow>(
    mode === "weekly"
      ? `
          WITH weekly_sessions AS (
            SELECT user_id, COALESCE(SUM(duration_minutes), 0)::int AS weekly_minutes
            FROM study_sessions
            WHERE COALESCE(started_at, created_at) >= CURRENT_DATE - INTERVAL '6 days'
            GROUP BY user_id
          ),
          weekly_tasks AS (
            SELECT user_id, COUNT(*)::int AS completed_tasks
            FROM tasks
            WHERE status = 'done'
              AND COALESCE(completed_at, updated_at, created_at) >= CURRENT_DATE - INTERVAL '6 days'
            GROUP BY user_id
          )
          SELECT
            p.id::text AS user_id,
            COALESCE(
              NULLIF(TRIM(p.full_name), ''),
              NULLIF(TRIM(p.name), ''),
              NULLIF(SPLIT_PART(COALESCE(p.email, ''), '@', 1), ''),
              'Student'
            ) AS full_name,
            p.semester,
            COALESCE(s.xp, 0)::int AS xp,
            COALESCE(s.level, 1)::int AS level,
            COALESCE(s.total_minutes, 0)::int AS total_minutes,
            (COALESCE(ws.weekly_minutes, 0) + (COALESCE(wt.completed_tasks, 0) * 10))::int AS weekly_score
          FROM profiles p
          LEFT JOIN user_stats s ON s.user_id = p.id
          LEFT JOIN weekly_sessions ws ON ws.user_id = p.id
          LEFT JOIN weekly_tasks wt ON wt.user_id = p.id
          WHERE COALESCE(p.role, 'student') = 'student'
            ${semesterClause}
          ORDER BY weekly_score DESC, COALESCE(s.xp, 0) DESC, p.created_at ASC
          LIMIT $1::int
        `
      : `
          SELECT
            p.id::text AS user_id,
            COALESCE(
              NULLIF(TRIM(p.full_name), ''),
              NULLIF(TRIM(p.name), ''),
              NULLIF(SPLIT_PART(COALESCE(p.email, ''), '@', 1), ''),
              'Student'
            ) AS full_name,
            p.semester,
            COALESCE(s.xp, 0)::int AS xp,
            COALESCE(s.level, 1)::int AS level,
            COALESCE(s.total_minutes, 0)::int AS total_minutes,
            0::int AS weekly_score
          FROM profiles p
          LEFT JOIN user_stats s ON s.user_id = p.id
          WHERE COALESCE(p.role, 'student') = 'student'
            ${semesterClause}
          ORDER BY COALESCE(s.xp, 0) DESC, COALESCE(s.total_minutes, 0) DESC, p.created_at ASC
          LIMIT $1::int
        `,
    params,
  );

  return result.rows.map((row, index) => ({
    rank: index + 1,
    id: row.user_id,
    name: row.full_name,
    semester: row.semester,
    xp: Number(row.xp ?? 0),
    level: Number(row.level ?? 1),
    totalMinutes: Number(row.total_minutes ?? 0),
    weeklyScore: Number((row as LeaderboardRow & { weekly_score?: number }).weekly_score ?? 0),
  }));
}
