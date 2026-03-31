import { addDays, daysBetween, getWeekDateKeys, toDateKey, todayKey } from "@/lib/dates";
import { generateId } from "@/lib/db";
import type {
  CampusMindDB,
  EnergyLevel,
  Subject,
  Task,
  TaskStatus,
  UserProfile,
} from "@/lib/types";

const DAY_ENERGY: EnergyLevel[] = [
  "deep",
  "deep",
  "light",
  "deep",
  "light",
  "recovery",
  "recovery",
];

type TaskCandidate = {
  title: string;
  subjectId: string;
  kind: Task["kind"];
  energy: EnergyLevel;
  estimatedMinutes: number;
  dueDate?: string;
  priority: number;
  sourceTaskId?: string;
};

function getUser(db: CampusMindDB, userId: string): UserProfile {
  const user = db.users.find((entry) => entry.id === userId);
  if (!user) {
    throw new Error("User not found");
  }
  return user;
}

function getSubjects(db: CampusMindDB, userId: string): Subject[] {
  return db.subjects.filter((subject) => subject.userId === userId);
}

function getDayEnergy(dayIndex: number, user: UserProfile): EnergyLevel {
  const baseline = DAY_ENERGY[dayIndex];

  if (user.studyPreference === "morning") {
    return baseline === "recovery" ? "light" : baseline;
  }

  if (user.studyPreference === "afternoon") {
    return baseline === "deep" ? "light" : baseline;
  }

  if (user.studyPreference === "night" || user.studyPreference === "evening") {
    return baseline === "light" ? "deep" : baseline;
  }

  return baseline;
}

function isEnergyCompatible(dayEnergy: EnergyLevel, taskEnergy: EnergyLevel): boolean {
  if (dayEnergy === "recovery") {
    return taskEnergy !== "deep";
  }

  if (dayEnergy === "light") {
    return taskEnergy !== "deep";
  }

  return true;
}

function getDailyCapacityMap(db: CampusMindDB, userId: string, weekDates: string[]): Map<string, number> {
  const map = new Map<string, number>(weekDates.map((date) => [date, 0]));

  db.tasks
    .filter(
      (task) =>
        task.userId === userId &&
        weekDates.includes(task.plannedDate) &&
        task.status === "todo",
    )
    .forEach((task) => {
      map.set(task.plannedDate, (map.get(task.plannedDate) ?? 0) + 1);
    });

  return map;
}

function pickPlannedDate(
  weekDates: string[],
  dayLoad: Map<string, number>,
  taskEnergy: EnergyLevel,
  user: UserProfile,
): string | null {
  for (let index = 0; index < weekDates.length; index += 1) {
    const date = weekDates[index];
    const currentLoad = dayLoad.get(date) ?? 0;

    if (currentLoad >= 3) {
      continue;
    }

    const dayEnergy = getDayEnergy(index, user);
    if (!isEnergyCompatible(dayEnergy, taskEnergy)) {
      continue;
    }

    dayLoad.set(date, currentLoad + 1);
    return date;
  }

  for (const date of weekDates) {
    const currentLoad = dayLoad.get(date) ?? 0;
    if (currentLoad < 3) {
      dayLoad.set(date, currentLoad + 1);
      return date;
    }
  }

  return null;
}

function buildExamCandidates(db: CampusMindDB, userId: string): TaskCandidate[] {
  const today = todayKey();
  const subjects = getSubjects(db, userId);

  return db.exams
    .filter((exam) => exam.userId === userId)
    .flatMap((exam) => {
      const daysToExam = daysBetween(today, exam.date);
      if (daysToExam < 0 || daysToExam > 21) {
        return [];
      }

      const subject = subjects.find((entry) => entry.id === exam.subjectId);
      const blocks = daysToExam <= 7 ? 3 : daysToExam <= 14 ? 2 : 1;

      return Array.from({ length: blocks }, (_, index) => ({
        title: `${subject?.name ?? "Subject"}: ${exam.title} revision block ${index + 1}`,
        subjectId: exam.subjectId,
        kind: "revision" as const,
        energy: daysToExam <= 10 ? "deep" : "light",
        estimatedMinutes: daysToExam <= 7 ? 90 : 75,
        dueDate: exam.date,
        priority: 100 - daysToExam * 2,
      }));
    });
}

function buildSyllabusCandidates(db: CampusMindDB, userId: string, weekStart: string): TaskCandidate[] {
  const subjects = getSubjects(db, userId);
  const dayOfMonth = Number(weekStart.slice(-2));

  return subjects.flatMap((subject) => {
    const topics = subject.syllabus;
    if (topics.length === 0) {
      return [];
    }

    const startIndex = dayOfMonth % topics.length;
    const topicsForWeek = [topics[startIndex], topics[(startIndex + 1) % topics.length]];

    return topicsForWeek.map((topic, index) => ({
      title:
        subject.difficulty === "hard"
          ? `${subject.name}: Deep work on ${topic}`
          : `${subject.name}: Build confidence in ${topic}`,
      subjectId: subject.id,
      kind: "study" as const,
      energy: subject.difficulty === "hard" ? "deep" : "light",
      estimatedMinutes: subject.difficulty === "hard" ? 90 : 60,
      priority: 50 - index * 3,
    }));
  });
}

function buildCarryOverCandidates(db: CampusMindDB, userId: string): TaskCandidate[] {
  const today = todayKey();

  return db.tasks
    .filter(
      (task) =>
        task.userId === userId &&
        task.status !== "done" &&
        task.plannedDate < today &&
        !task.rescheduledFromTaskId,
    )
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
    .slice(0, 5)
    .map((task) => ({
      title: `${task.title} (recalibrated)`,
      subjectId: task.subjectId,
      kind: task.kind,
      energy: task.energy,
      estimatedMinutes: task.estimatedMinutes,
      dueDate: task.dueDate,
      priority: 80,
      sourceTaskId: task.id,
    }));
}

function removeAutoPlannedTodos(db: CampusMindDB, userId: string, weekDates: string[]): void {
  db.tasks = db.tasks.filter((task) => {
    if (task.userId !== userId) {
      return true;
    }

    if (!weekDates.includes(task.plannedDate)) {
      return true;
    }

    if (task.status !== "todo") {
      return true;
    }

    return task.origin === "manual";
  });
}

export function generateWeeklyPlan(
  db: CampusMindDB,
  userId: string,
  weekStart?: string,
): { created: number; weekDates: string[] } {
  const weekDates = getWeekDateKeys(weekStart);
  const normalizedWeekStart = weekDates[0];
  const user = getUser(db, userId);

  removeAutoPlannedTodos(db, userId, weekDates);

  const candidates = [
    ...buildCarryOverCandidates(db, userId),
    ...buildExamCandidates(db, userId),
    ...buildSyllabusCandidates(db, userId, normalizedWeekStart),
  ].sort((a, b) => b.priority - a.priority);

  const dayLoad = getDailyCapacityMap(db, userId, weekDates);
  const now = new Date().toISOString();
  let created = 0;

  for (const candidate of candidates) {
    const plannedDate = pickPlannedDate(weekDates, dayLoad, candidate.energy, user);
    if (!plannedDate) {
      continue;
    }

    const alreadyExists = db.tasks.some(
      (task) =>
        task.userId === userId &&
        task.plannedDate === plannedDate &&
        task.title === candidate.title &&
        task.status === "todo",
    );

    if (alreadyExists) {
      continue;
    }

    db.tasks.push({
      id: generateId("task"),
      userId,
      subjectId: candidate.subjectId,
      title: candidate.title,
      kind: candidate.kind,
      energy: candidate.energy,
      status: "todo",
      plannedDate,
      dueDate: candidate.dueDate,
      estimatedMinutes: candidate.estimatedMinutes,
      createdAt: now,
      origin: candidate.sourceTaskId ? "rescheduled" : "generated",
      rescheduledFromTaskId: candidate.sourceTaskId,
    });

    created += 1;
  }

  return { created, weekDates };
}

export function rescheduleMissedTasks(
  db: CampusMindDB,
  userId: string,
  weekStart?: string,
): { moved: number; weekDates: string[] } {
  const weekDates = getWeekDateKeys(weekStart);
  const user = getUser(db, userId);
  const dayLoad = getDailyCapacityMap(db, userId, weekDates);
  const now = new Date().toISOString();

  const missedTasks = db.tasks
    .filter((task) => task.userId === userId && task.status === "missed")
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
    .slice(0, 6);

  let moved = 0;

  for (const missedTask of missedTasks) {
    const alreadyRescheduled = db.tasks.some(
      (task) => task.rescheduledFromTaskId === missedTask.id && task.status === "todo",
    );

    if (alreadyRescheduled) {
      continue;
    }

    const plannedDate = pickPlannedDate(weekDates, dayLoad, missedTask.energy, user);
    if (!plannedDate) {
      continue;
    }

    db.tasks.push({
      ...missedTask,
      id: generateId("task"),
      status: "todo",
      plannedDate,
      createdAt: now,
      origin: "rescheduled",
      rescheduledFromTaskId: missedTask.id,
    });

    moved += 1;
  }

  return { moved, weekDates };
}

export function addManualTask(
  db: CampusMindDB,
  input: {
    userId: string;
    subjectId: string;
    title: string;
    plannedDate: string;
    energy: EnergyLevel;
    estimatedMinutes: number;
  },
): Task {
  const now = new Date().toISOString();
  const task: Task = {
    id: generateId("task"),
    userId: input.userId,
    subjectId: input.subjectId,
    title: input.title,
    kind: "assignment",
    energy: input.energy,
    status: "todo",
    plannedDate: input.plannedDate,
    estimatedMinutes: input.estimatedMinutes,
    createdAt: now,
    origin: "manual",
  };

  db.tasks.push(task);
  return task;
}

export function updateTask(
  db: CampusMindDB,
  userId: string,
  taskId: string,
  payload: { status?: TaskStatus; plannedDate?: string },
): Task {
  const task = db.tasks.find((entry) => entry.id === taskId && entry.userId === userId);
  if (!task) {
    throw new Error("Task not found or access denied");
  }

  if (payload.status) {
    task.status = payload.status;
    if (payload.status === "done") {
      task.completedAt = new Date().toISOString();
    }
  }

  if (payload.plannedDate) {
    task.plannedDate = payload.plannedDate;
    if (task.status === "missed") {
      task.status = "todo";
    }
  }

  return task;
}

export function getPlannerView(db: CampusMindDB, userId: string, weekStart?: string) {
  const weekDates = getWeekDateKeys(weekStart);
  const subjects = getSubjects(db, userId);

  const subjectNameById = new Map(subjects.map((subject) => [subject.id, subject.name]));

  const tasksByDate = weekDates.map((date) => {
    const tasks = db.tasks
      .filter((task) => task.userId === userId && task.plannedDate === date)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((task) => ({
        ...task,
        subjectName: subjectNameById.get(task.subjectId) ?? "General",
      }));

    return {
      date,
      tasks,
      remainingSlots: Math.max(0, 3 - tasks.filter((task) => task.status === "todo").length),
    };
  });

  const summary = {
    total: tasksByDate.reduce((acc, day) => acc + day.tasks.length, 0),
    completed: tasksByDate.reduce(
      (acc, day) => acc + day.tasks.filter((task) => task.status === "done").length,
      0,
    ),
    missed: tasksByDate.reduce(
      (acc, day) => acc + day.tasks.filter((task) => task.status === "missed").length,
      0,
    ),
  };

  return { weekDates, tasksByDate, summary };
}

export function clearLegacyAutoGeneratedTasks(db: CampusMindDB, userId: string): number {
  const userTasks = db.tasks.filter((task) => task.userId === userId);
  if (userTasks.length === 0) {
    return 0;
  }

  const hasManualHistory = userTasks.some((task) => task.origin === "manual");
  const hasCompletedHistory = userTasks.some(
    (task) => task.status === "done" || Boolean(task.completedAt),
  );

  if (hasManualHistory || hasCompletedHistory) {
    return 0;
  }

  const removableCount = userTasks.filter(
    (task) => task.origin === "generated" || task.origin === "rescheduled",
  ).length;

  if (removableCount === 0) {
    return 0;
  }

  db.tasks = db.tasks.filter(
    (task) =>
      !(
        task.userId === userId &&
        (task.origin === "generated" || task.origin === "rescheduled")
      ),
  );

  return removableCount;
}

export function getEnergySuggestion(user: UserProfile, dateKey: string): {
  level: EnergyLevel;
  message: string;
} {
  const dayIndex = new Date(`${dateKey}T00:00:00`).getDay();
  const normalizedDayIndex = dayIndex === 0 ? 6 : dayIndex - 1;
  const level = getDayEnergy(normalizedDayIndex, user);

  if (level === "deep") {
    return {
      level,
      message: "Deep work day. Focus on one hard topic and keep admin tasks minimal.",
    };
  }

  if (level === "recovery") {
    return {
      level,
      message: "Recovery day. Keep work light and consolidate notes without pressure.",
    };
  }

  return {
    level,
    message: "Light focus day. Pick smaller wins and maintain momentum.",
  };
}

export function markOverdueAsMissed(db: CampusMindDB, userId: string): number {
  const today = todayKey();
  let changed = 0;

  db.tasks.forEach((task) => {
    if (task.userId !== userId) {
      return;
    }

    if (task.status !== "todo") {
      return;
    }

    if (task.plannedDate < today) {
      task.status = "missed";
      changed += 1;
    }
  });

  return changed;
}

export function suggestNextStudyWindow(): string {
  const hour = new Date().getHours();

  if (hour < 11) {
    return "08:00 - 10:00";
  }

  if (hour < 17) {
    return "15:00 - 17:00";
  }

  return "19:00 - 21:00";
}

export function defaultPlannedDate(): string {
  return toDateKey(addDays(new Date(), 1));
}

