import { dbQuery } from "@/lib/db";

type ProfileRow = {
  full_name: string | null;
  semester: number | null;
  field_of_study: string | null;
  preferred_study_time: string | null;
};

type StatsRow = {
  xp: number | null;
  level: number | null;
  total_minutes: number | null;
  current_streak: number | null;
  best_streak: number | null;
};

type SubjectRow = {
  id: string;
  name: string;
};

type TaskRow = {
  subject_id: string | null;
  status: string | null;
  planned_for: string | null;
  completed_at: string | null;
};

type SessionRow = {
  subject_id: string | null;
  duration_minutes: number | null;
  started_at: string | null;
};

type PeerSessionRow = {
  status: string | null;
  duration_minutes: number | null;
  scheduled_at: string | null;
};

type BadgeRow = {
  code: string;
  name: string;
};

export type WrappedAnalytics = {
  student: string;
  semesterLabel: string;
  narrative: string;
  storyBeat: string;
  cards: Array<{
    key: string;
    title: string;
    value: string;
    detail: string;
  }>;
  shareHighlights: Array<{
    label: string;
    value: string;
  }>;
  badgeHighlights: Array<{
    code: string;
    name: string;
  }>;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDaysUtc(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIso(value: string | null): Date | null {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function gradeFromScore(score: number): string {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  return "D";
}

function weekdayLabel(date: Date): string {
  return date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

function timePreferenceLabel(value: string | null): string {
  if (value === "morning" || value === "afternoon" || value === "evening") {
    return value;
  }
  return "steady";
}

export async function getWrappedAnalytics(userId: string): Promise<WrappedAnalytics> {
  const [profileRes, statsRes, subjectsRes, tasksRes, sessionsRes, peerSessionsRes, badgeRes] =
    await Promise.all([
      dbQuery<ProfileRow>(
        `
          SELECT full_name, semester, field_of_study, preferred_study_time
          FROM profiles
          WHERE id = $1::uuid
          LIMIT 1
        `,
        [userId],
      ),
      dbQuery<StatsRow>(
        `
          SELECT xp, level, total_minutes, current_streak, best_streak
          FROM user_stats
          WHERE user_id = $1::uuid
          LIMIT 1
        `,
        [userId],
      ),
      dbQuery<SubjectRow>(
        `
          SELECT id::text, name
          FROM subjects
          WHERE user_id = $1::uuid
          ORDER BY name ASC
        `,
        [userId],
      ),
      dbQuery<TaskRow>(
        `
          SELECT subject_id::text, status, planned_for::text, completed_at::text
          FROM tasks
          WHERE user_id = $1::uuid
        `,
        [userId],
      ),
      dbQuery<SessionRow>(
        `
          SELECT subject_id::text, duration_minutes, started_at::text
          FROM study_sessions
          WHERE user_id = $1::uuid
        `,
        [userId],
      ),
      dbQuery<PeerSessionRow>(
        `
          SELECT s.status, s.duration_minutes, s.scheduled_at::text
          FROM peer_sessions s
          INNER JOIN peer_matches m ON m.id = s.match_id
          WHERE m.user_a = $1::uuid OR m.user_b = $1::uuid
        `,
        [userId],
      ),
      dbQuery<BadgeRow>(
        `
          SELECT b.code, b.name
          FROM user_badges ub
          INNER JOIN badges b ON b.id = ub.badge_id
          WHERE ub.user_id = $1::uuid
          ORDER BY ub.earned_at DESC
          LIMIT 4
        `,
        [userId],
      ),
    ]);

  const profile = profileRes.rows[0];
  if (!profile) {
    throw new Error("Could not load wrapped profile.");
  }

  const stats = statsRes.rows[0] ?? {
    xp: 0,
    level: 1,
    total_minutes: 0,
    current_streak: 0,
    best_streak: 0,
  };

  const subjectNameById = new Map(subjectsRes.rows.map((row) => [row.id, row.name]));
  const tasks = tasksRes.rows;
  const sessions = sessionsRes.rows;
  const peerSessions = peerSessionsRes.rows;

  const subjectMinutes = new Map<string, number>();
  const subjectTaskTotals = new Map<string, { total: number; done: number; recentDone: number }>();
  const dayMinutes = new Map<string, number>();
  const weekdayMinutes = new Map<string, number>();

  const recentCutoff = addDaysUtc(startOfUtcDay(new Date()), -14);

  for (const session of sessions) {
    const startedAt = parseIso(session.started_at);
    const duration = Math.max(0, Number(session.duration_minutes ?? 0));
    const subjectKey = session.subject_id ?? "__general__";
    subjectMinutes.set(subjectKey, (subjectMinutes.get(subjectKey) ?? 0) + duration);

    if (startedAt) {
      const dateKey = toDateKey(startedAt);
      dayMinutes.set(dateKey, (dayMinutes.get(dateKey) ?? 0) + duration);
      const weekday = weekdayLabel(startedAt);
      weekdayMinutes.set(weekday, (weekdayMinutes.get(weekday) ?? 0) + duration);
    }
  }

  for (const task of tasks) {
    const subjectKey = task.subject_id ?? "__general__";
    const current = subjectTaskTotals.get(subjectKey) ?? { total: 0, done: 0, recentDone: 0 };
    current.total += 1;

    if (task.status === "done") {
      current.done += 1;
      const completedAt = parseIso(task.completed_at);
      if (completedAt && completedAt >= recentCutoff) {
        current.recentDone += 1;
      }
    }

    subjectTaskTotals.set(subjectKey, current);
  }

  const subjectSummaries = [...new Set([...subjectMinutes.keys(), ...subjectTaskTotals.keys()])]
    .map((subjectKey) => {
      const minutes = subjectMinutes.get(subjectKey) ?? 0;
      const taskStats = subjectTaskTotals.get(subjectKey) ?? { total: 0, done: 0, recentDone: 0 };
      const completionRate = taskStats.done / Math.max(taskStats.total, 1);
      return {
        subject: subjectKey === "__general__" ? "General" : subjectNameById.get(subjectKey) ?? "General",
        minutes,
        totalTasks: taskStats.total,
        doneTasks: taskStats.done,
        recentDone: taskStats.recentDone,
        pendingTasks: taskStats.total - taskStats.done,
        completionRate,
      };
    })
    .sort((a, b) => b.minutes - a.minutes || b.doneTasks - a.doneTasks);

  const mostStudied = subjectSummaries[0] ?? {
    subject: "General",
    minutes: 0,
    totalTasks: 0,
    doneTasks: 0,
    recentDone: 0,
    pendingTasks: 0,
    completionRate: 0,
  };

  const mostAvoided =
    [...subjectSummaries]
      .filter((subject) => subject.totalTasks > 0)
      .sort((a, b) => {
        const aAvoidance = a.pendingTasks / Math.max(a.totalTasks, 1);
        const bAvoidance = b.pendingTasks / Math.max(b.totalTasks, 1);
        if (bAvoidance !== aAvoidance) {
          return bAvoidance - aAvoidance;
        }
        return b.pendingTasks - a.pendingTasks;
      })[0] ?? mostStudied;

  const strongestComeback =
    [...subjectSummaries]
      .filter((subject) => subject.recentDone > 0)
      .sort((a, b) => {
        const aScore = a.recentDone * 3 + a.pendingTasks;
        const bScore = b.recentDone * 3 + b.pendingTasks;
        return bScore - aScore;
      })[0] ?? mostStudied;

  const sortedStudyDays = [...dayMinutes.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  let longestStreak = 0;
  let runningStreak = 0;
  let previousKey: string | null = null;

  for (const [dateKey, minutes] of sortedStudyDays) {
    if (minutes < 30) {
      continue;
    }

    if (previousKey) {
      const previousDate = new Date(`${previousKey}T00:00:00.000Z`);
      const expectedNext = toDateKey(addDaysUtc(previousDate, 1));
      runningStreak = expectedNext === dateKey ? runningStreak + 1 : 1;
    } else {
      runningStreak = 1;
    }

    longestStreak = Math.max(longestStreak, runningStreak);
    previousKey = dateKey;
  }

  const topStudyDay =
    [...weekdayMinutes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Wednesday";

  const totalMinutes = Math.max(0, Number(stats.total_minutes ?? 0));
  const totalFocusHours = `${(totalMinutes / 60).toFixed(totalMinutes >= 600 ? 0 : 1)}h`;
  const completedTasks = tasks.filter((task) => task.status === "done").length;
  const deepSessions = sessions.filter((session) => Number(session.duration_minutes ?? 0) >= 50).length;
  const activeDaysLast28 = [...dayMinutes.entries()].filter(([dateKey, minutes]) => {
    if (minutes < 30) {
      return false;
    }
    const date = new Date(`${dateKey}T00:00:00.000Z`);
    return date >= addDaysUtc(startOfUtcDay(new Date()), -28);
  }).length;
  const consistencyScore = clamp(Math.round((activeDaysLast28 / 28) * 100), 0, 100);
  const consistencyGrade = gradeFromScore(consistencyScore);
  const peerCompletedCount = peerSessions.filter((session) => session.status === "completed").length;
  const peerImpactScore = clamp(Math.round(peerCompletedCount * 18 + deepSessions * 4), 0, 100);

  const storyBeat =
    completedTasks >= 8
      ? "You turned steady planning into real output."
      : deepSessions >= 4
        ? "Your focus quality is improving, not just your raw hours."
        : "Your semester is still taking shape, but the rhythm is visible now.";

  const narrative = `${profile.full_name ?? "Student"} in ${
    profile.field_of_study ?? "your program"
  } built ${totalFocusHours} of focused work, held a ${Math.max(
    longestStreak,
    Number(stats.best_streak ?? 0),
  )}-day best streak, and kept ${mostStudied.subject} as the anchor subject. Your ${
    timePreferenceLabel(profile.preferred_study_time)
  } rhythm is becoming a reliable advantage.`;

  return {
    student: profile.full_name ?? "Student",
    semesterLabel: profile.semester ? `Semester ${profile.semester}` : "Semester view",
    narrative,
    storyBeat,
    cards: [
      {
        key: "most-studied",
        title: "Most studied subject",
        value: mostStudied.subject,
        detail: `${Math.round(mostStudied.minutes)} focused minutes logged`,
      },
      {
        key: "most-avoided",
        title: "Most avoided subject",
        value: mostAvoided.subject,
        detail: `${mostAvoided.pendingTasks} tasks still waiting for closure`,
      },
      {
        key: "strongest-comeback",
        title: "Strongest comeback",
        value: strongestComeback.subject,
        detail: `${strongestComeback.recentDone} wins in the last two weeks`,
      },
      {
        key: "focus-hours",
        title: "Total focus hours",
        value: totalFocusHours,
        detail: `${Math.round(totalMinutes)} minutes of study sessions`,
      },
      {
        key: "best-streak",
        title: "Best streak",
        value: `${Math.max(longestStreak, Number(stats.best_streak ?? 0))} days`,
        detail: `${Math.max(0, Number(stats.current_streak ?? 0))}-day streak active now`,
      },
      {
        key: "top-study-day",
        title: "Top study day",
        value: topStudyDay,
        detail: "This is where your focus naturally peaks",
      },
      {
        key: "peer-impact",
        title: "Peer impact",
        value: `${peerImpactScore}/100`,
        detail: `${peerCompletedCount} collaborative sessions shaped your progress`,
      },
      {
        key: "consistency-grade",
        title: "Consistency grade",
        value: consistencyGrade,
        detail: `${activeDaysLast28} active study days in the last four weeks`,
      },
    ],
    shareHighlights: [
      { label: "XP", value: String(Math.max(0, Number(stats.xp ?? 0))) },
      { label: "Level", value: `Lv ${Math.max(1, Number(stats.level ?? 1))}` },
      { label: "Tasks completed", value: String(completedTasks) },
      { label: "Deep sessions", value: String(deepSessions) },
    ],
    badgeHighlights: badgeRes.rows.slice(0, 3),
  };
}
