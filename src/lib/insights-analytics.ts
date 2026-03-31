import type { SupabaseClient } from "@supabase/supabase-js";

type SessionRow = {
  id: string;
  subject_id: string | null;
  task_id: string | null;
  started_at: string | null;
  ended_at: string | null;
  duration_minutes: number | null;
  difficulty: string | null;
};

type TaskRow = {
  id: string;
  subject_id: string | null;
  status: string | null;
  difficulty: string | null;
  completed_at: string | null;
  planned_for: string | null;
};

type SubjectRow = {
  id: string;
  name: string | null;
};

export type InsightsAnalytics = {
  minutesThisWeek: number;
  minutesLastWeek: number;
  percentChange: number;
  currentStreak: number;
  longestStreak: number;
  bestFocusWindow: string;
  busiestDay: string;
  weakestDay: string;
  consistencySummary: string;
  weeklyComparison: Array<{ name: "Last Week" | "This Week"; minutes: number }>;
  dailyTrend: Array<{ day: string; minutes: number; completed_tasks: number }>;
  subjectBreakdown: Array<{
    subject_name: string;
    total_minutes: number;
    completion_rate: number;
    completed_tasks: number;
    total_tasks: number;
  }>;
  deepLight: Array<{ name: "Deep" | "Light"; value: number }>;
  timeOfDay: Array<{ name: string; value: number }>;
  recommendations: string[];
  weeklySummary: string;
  completedTasksThisWeek: number;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDaysUtc(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function startOfWeekMondayUtc(date: Date): Date {
  const dayStart = startOfUtcDay(date);
  const weekday = dayStart.getUTCDay(); // 0 Sun ... 6 Sat
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  return addDaysUtc(dayStart, offsetToMonday);
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIso(iso: string | null): Date | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function inRange(startInclusive: Date, endExclusive: Date, value: Date): boolean {
  return value.getTime() >= startInclusive.getTime() && value.getTime() < endExclusive.getTime();
}

function normalizedDifficulty(value: string | null | undefined): "easy" | "moderate" | "hard" {
  if (value === "easy" || value === "hard") {
    return value;
  }
  return "moderate";
}

function normalizeStatus(value: string | null | undefined): "todo" | "doing" | "done" | "skipped" {
  if (value === "doing" || value === "done" || value === "skipped") {
    return value;
  }
  return "todo";
}

function safeMinutes(value: number | null | undefined): number {
  return Math.max(0, Number(value ?? 0));
}

function sortDateKeysAsc(a: string, b: string): number {
  return a.localeCompare(b);
}

function dateKeyToUtcDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export async function getInsightsAnalytics(
  supabase: SupabaseClient,
  userId: string,
): Promise<InsightsAnalytics> {
  const [sessionsRes, tasksRes, subjectsRes] = await Promise.all([
    supabase
      .from("study_sessions")
      .select("id, subject_id, task_id, started_at, ended_at, duration_minutes, difficulty")
      .eq("user_id", userId),
    supabase
      .from("tasks")
      .select("id, subject_id, status, difficulty, completed_at, planned_for")
      .eq("user_id", userId),
    supabase.from("subjects").select("id, name").eq("user_id", userId),
  ]);

  if (sessionsRes.error) {
    throw new Error(`Could not load study sessions: ${sessionsRes.error.message}`);
  }
  if (tasksRes.error) {
    throw new Error(`Could not load tasks: ${tasksRes.error.message}`);
  }
  if (subjectsRes.error) {
    throw new Error(`Could not load subjects: ${subjectsRes.error.message}`);
  }

  const sessions = (sessionsRes.data ?? []) as SessionRow[];
  const tasks = (tasksRes.data ?? []) as TaskRow[];
  const subjects = (subjectsRes.data ?? []) as SubjectRow[];

  const now = new Date();
  const thisWeekStart = startOfWeekMondayUtc(now);
  const lastWeekStart = addDaysUtc(thisWeekStart, -7);
  const nextWeekStart = addDaysUtc(thisWeekStart, 7);

  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const subjectsById = new Map(
    subjects.map((subject) => [subject.id, subject.name?.trim() || "General"]),
  );

  let minutesThisWeek = 0;
  let minutesLastWeek = 0;
  let deepMinutes = 0;
  let lightMinutes = 0;

  const dayTotals = new Map<string, number>();
  const subjectMinutes = new Map<string, number>();
  const timeOfDayBuckets = new Map<string, number>([
    ["Morning", 0],
    ["Afternoon", 0],
    ["Evening", 0],
  ]);

  for (const session of sessions) {
    const started = parseIso(session.started_at);
    if (!started) {
      continue;
    }

    const duration = safeMinutes(session.duration_minutes);
    const dateKey = toUtcDateKey(started);
    dayTotals.set(dateKey, (dayTotals.get(dateKey) ?? 0) + duration);

    if (inRange(thisWeekStart, nextWeekStart, started)) {
      minutesThisWeek += duration;
    } else if (inRange(lastWeekStart, thisWeekStart, started)) {
      minutesLastWeek += duration;
    }

    const relatedTask = session.task_id ? tasksById.get(session.task_id) : null;
    const taskDifficulty = normalizedDifficulty(relatedTask?.difficulty ?? session.difficulty);
    const isDeep = duration >= 50 || taskDifficulty === "hard";
    if (inRange(thisWeekStart, nextWeekStart, started)) {
      if (isDeep) {
        deepMinutes += duration;
      } else {
        lightMinutes += duration;
      }
    }

    const resolvedSubjectId = session.subject_id ?? relatedTask?.subject_id ?? null;
    const bucket = resolvedSubjectId ?? "__general__";
    subjectMinutes.set(bucket, (subjectMinutes.get(bucket) ?? 0) + duration);

    const hour = started.getUTCHours();
    const timeOfDayLabel = hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
    timeOfDayBuckets.set(timeOfDayLabel, (timeOfDayBuckets.get(timeOfDayLabel) ?? 0) + duration);
  }

  const tasksBySubject = new Map<string, { total: number; completed: number }>();
  const completedTasksByDay = new Map<string, number>();
  let completedTasksThisWeek = 0;

  for (const task of tasks) {
    const bucket = task.subject_id ?? "__general__";
    const current = tasksBySubject.get(bucket) ?? { total: 0, completed: 0 };
    current.total += 1;

    const status = normalizeStatus(task.status);
    if (status === "done") {
      current.completed += 1;

      const completedAt = parseIso(task.completed_at);
      if (completedAt) {
        const completedDateKey = toUtcDateKey(completedAt);
        completedTasksByDay.set(
          completedDateKey,
          (completedTasksByDay.get(completedDateKey) ?? 0) + 1,
        );
        if (inRange(thisWeekStart, nextWeekStart, completedAt)) {
          completedTasksThisWeek += 1;
        }
      } else if (task.planned_for) {
        const plannedDate = dateKeyToUtcDate(task.planned_for);
        if (inRange(thisWeekStart, nextWeekStart, plannedDate)) {
          completedTasksThisWeek += 1;
        }
      }
    }

    tasksBySubject.set(bucket, current);
  }

  const allSubjectBuckets = new Set<string>([
    ...subjectsById.keys(),
    ...subjectMinutes.keys(),
    ...tasksBySubject.keys(),
  ]);

  const subjectBreakdown = [...allSubjectBuckets]
    .map((subjectId) => {
      const aggregate = tasksBySubject.get(subjectId) ?? { total: 0, completed: 0 };
      const totalTasks = aggregate.total;
      const completedTasks = aggregate.completed;
      const completionRate = completedTasks / Math.max(totalTasks, 1);

      return {
        subject_name:
          subjectId === "__general__" ? "General" : (subjectsById.get(subjectId) ?? "General"),
        total_minutes: Math.round(subjectMinutes.get(subjectId) ?? 0),
        completion_rate: Number(completionRate.toFixed(2)),
        completed_tasks: completedTasks,
        total_tasks: totalTasks,
      };
    })
    .sort((a, b) => {
      if (b.total_minutes !== a.total_minutes) {
        return b.total_minutes - a.total_minutes;
      }
      return a.subject_name.localeCompare(b.subject_name);
    });

  let currentStreak = 0;
  let cursor = startOfUtcDay(now);
  while ((dayTotals.get(toUtcDateKey(cursor)) ?? 0) >= 30) {
    currentStreak += 1;
    cursor = addDaysUtc(cursor, -1);
  }

  const activeDayKeys = [...dayTotals.entries()]
    .filter(([, total]) => total >= 30)
    .map(([dateKey]) => dateKey)
    .sort(sortDateKeysAsc);

  let longestStreak = 0;
  let running = 0;
  let previousKey: string | null = null;
  for (const dateKey of activeDayKeys) {
    if (previousKey) {
      const prevDate = dateKeyToUtcDate(previousKey);
      const expectedNext = toUtcDateKey(addDaysUtc(prevDate, 1));
      if (dateKey === expectedNext) {
        running += 1;
      } else {
        running = 1;
      }
    } else {
      running = 1;
    }
    longestStreak = Math.max(longestStreak, running);
    previousKey = dateKey;
  }

  const percentChange = Number(
    (((minutesThisWeek - minutesLastWeek) / Math.max(minutesLastWeek, 1)) * 100).toFixed(1),
  );
  const totalWeekMinutes = Math.max(0, deepMinutes + lightMinutes);
  const deepRatio = totalWeekMinutes > 0 ? (deepMinutes / totalWeekMinutes) * 100 : 0;
  const today = startOfUtcDay(now);
  const dailyTrend = Array.from({ length: 7 }, (_, index) => {
    const day = addDaysUtc(today, index - 6);
    const dayKey = toUtcDateKey(day);
    return {
      day: day.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
      minutes: Math.round(dayTotals.get(dayKey) ?? 0),
      completed_tasks: completedTasksByDay.get(dayKey) ?? 0,
    };
  });
  const busiestDay = [...dailyTrend].sort((a, b) => b.minutes - a.minutes)[0]?.day ?? "Wed";
  const weakestDay =
    [...dailyTrend]
      .filter((entry) => entry.minutes > 0)
      .sort((a, b) => a.minutes - b.minutes)[0]?.day ?? "Fri";
  const timeOfDay = [...timeOfDayBuckets.entries()].map(([name, value]) => ({
    name,
    value: Math.round(value),
  }));
  const bestFocusWindow =
    [...timeOfDay].sort((a, b) => b.value - a.value)[0]?.name.toLowerCase() ?? "morning";
  const activeDays = dailyTrend.filter((entry) => entry.minutes >= 30).length;
  const consistencySummary =
    activeDays >= 5
      ? "You kept a strong weekly rhythm with study on most days."
      : activeDays >= 3
        ? "Your rhythm is forming, but there are still some quiet gaps midweek."
        : "Your consistency is still fragile. A smaller daily session target may help.";

  const recommendations: string[] = [];
  if (currentStreak === 0) {
    recommendations.push("Start with a 25-min recovery session today.");
  }
  recommendations.unshift(`You focus better in the ${bestFocusWindow}.`);

  const atRiskSubject = subjectBreakdown.find(
    (subject) => subject.total_tasks > 0 && subject.completion_rate < 0.4,
  );
  if (atRiskSubject) {
    recommendations.push(`Consider prioritizing ${atRiskSubject.subject_name}.`);
  }

  if (minutesThisWeek < minutesLastWeek) {
    recommendations.push("Your focus dropped this week. Try shorter sessions.");
  }

  if (totalWeekMinutes > 0 && deepRatio < 40) {
    recommendations.push("Add more deep work sessions.");
  }

  if (recommendations.length === 0) {
    recommendations.push("You are building strong momentum. Keep your current weekly rhythm.");
  }
  if (recommendations.length < 2) {
    recommendations.push("Review tomorrow's top 2 tasks tonight to reduce start friction.");
  }
  const midweekMinutes = dailyTrend
    .filter((entry) => entry.day === "Wed" || entry.day === "Thu")
    .reduce((sum, entry) => sum + entry.minutes, 0);
  const edgeMinutes = dailyTrend
    .filter((entry) => entry.day === "Mon" || entry.day === "Tue" || entry.day === "Sat")
    .reduce((sum, entry) => sum + entry.minutes, 0);
  if (midweekMinutes < edgeMinutes / 2) {
    recommendations.push("Your midweek completion drops. Protect Wednesday with one non-negotiable block.");
  }

  const topSubject = subjectBreakdown[0]?.subject_name ?? "General";
  const weeklySummary = `This week you studied ${minutesThisWeek} minutes, completed ${completedTasksThisWeek} tasks, and maintained a ${currentStreak}-day streak. Your most focused subject was ${topSubject}. Keep building momentum.`;

  return {
    minutesThisWeek,
    minutesLastWeek,
    percentChange,
    currentStreak,
    longestStreak,
    bestFocusWindow,
    busiestDay,
    weakestDay,
    consistencySummary,
    weeklyComparison: [
      { name: "Last Week", minutes: minutesLastWeek },
      { name: "This Week", minutes: minutesThisWeek },
    ],
    dailyTrend,
    subjectBreakdown,
    deepLight: [
      { name: "Deep", value: Math.round(deepMinutes) },
      { name: "Light", value: Math.round(lightMinutes) },
    ],
    timeOfDay,
    recommendations: recommendations.slice(0, 4),
    weeklySummary,
    completedTasksThisWeek,
  };
}
