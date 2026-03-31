import { addDays, getWeekDateKeys, todayKey, toDateKey } from "@/lib/dates";
import { getEnergySuggestion, suggestNextStudyWindow } from "@/lib/planner";
import type { CampusMindDB, EnergyLevel } from "@/lib/types";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function gradeFromScore(score: number): string {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  return "D";
}

function getCurrentStreak(doneDateKeys: string[], today: string): number {
  const doneSet = new Set(doneDateKeys.filter((date) => date <= today));
  let streak = 0;
  let cursor = today;

  while (doneSet.has(cursor)) {
    streak += 1;
    cursor = toDateKey(addDays(new Date(`${cursor}T00:00:00`), -1));
  }

  return streak;
}

export function getDashboardPayload(db: CampusMindDB, userId: string) {
  const user = db.users.find((entry) => entry.id === userId);
  if (!user) {
    throw new Error("User not found");
  }

  const today = todayKey();
  const weekDates = getWeekDateKeys();

  const todayFocus = db.tasks
    .filter((task) => task.userId === userId && task.plannedDate === today && task.status === "todo")
    .slice(0, 3)
    .map((task) => {
      const subject = db.subjects.find((subjectEntry) => subjectEntry.id === task.subjectId);
      return {
        id: task.id,
        title: task.title,
        subject: subject?.name ?? "General",
        energy: task.energy,
        minutes: task.estimatedMinutes,
      };
    });

  const upcomingExams = db.exams
    .filter((exam) => exam.userId === userId && exam.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4)
    .map((exam) => {
      const subject = db.subjects.find((subjectEntry) => subjectEntry.id === exam.subjectId);
      return {
        id: exam.id,
        label: exam.title,
        date: exam.date,
        subject: subject?.name ?? "General",
      };
    });

  const upcomingTaskDeadlines = db.tasks
    .filter(
      (task) =>
        task.userId === userId &&
        task.dueDate &&
        task.status !== "done" &&
        task.dueDate >= today &&
        task.dueDate <= toDateKey(addDays(new Date(), 14)),
    )
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
    .slice(0, 3)
    .map((task) => ({
      id: task.id,
      label: task.title,
      date: task.dueDate,
      subject:
        db.subjects.find((subjectEntry) => subjectEntry.id === task.subjectId)?.name ?? "General",
    }));

  const missedInWeek = db.tasks.filter(
    (task) =>
      task.userId === userId && task.status === "missed" && weekDates.includes(task.plannedDate),
  ).length;

  const overdueTodos = db.tasks.filter(
    (task) => task.userId === userId && task.status === "todo" && task.plannedDate < today,
  ).length;

  const weeklyTasks = db.tasks.filter(
    (task) => task.userId === userId && weekDates.includes(task.plannedDate),
  );
  const allDoneDates = db.tasks
    .filter((task) => task.userId === userId && task.status === "done")
    .map((task) => task.plannedDate);
  const currentStreak = getCurrentStreak(allDoneDates, today);

  const completed = weeklyTasks.filter((task) => task.status === "done").length;
  const planned = weeklyTasks.length;

  const weeklySnapshot = {
    completed,
    planned,
    completionRate: planned === 0 ? 0 : Math.round((completed / planned) * 100),
    peerSessions: db.peerSessions.filter(
      (session) =>
        session.userId === userId &&
        session.status === "completed" &&
        weekDates.includes(toDateKey(new Date(session.scheduledAt))),
    ).length,
  };

  return {
    user,
    todayFocus,
    energySuggestion: {
      ...getEnergySuggestion(user, today),
      recommendedWindow: suggestNextStudyWindow(),
    },
    upcoming: [...upcomingExams, ...upcomingTaskDeadlines]
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))
      .slice(0, 6),
    behindSchedule:
      missedInWeek + overdueTodos > 2
        ? {
            active: true,
            message:
              "You are slightly behind. CampusMind can rebalance your week without adding pressure.",
          }
        : {
            active: false,
            message: "You are on a stable pace this week.",
          },
    quickStart: {
      focusTimerMinutes: user.sessionLength ?? 50,
      findPeerPath: "/peer-exchange",
    },
    weeklySnapshot: {
      ...weeklySnapshot,
      streak: currentStreak,
    },
  };
}

export function getInsightsPayload(db: CampusMindDB, userId: string) {
  const user = db.users.find((entry) => entry.id === userId);
  if (!user) {
    throw new Error("User not found");
  }

  const weekDates = getWeekDateKeys();
  const userTasks = db.tasks.filter((task) => task.userId === userId);

  const dayChart = weekDates.map((date) => {
    const planned = userTasks.filter((task) => task.plannedDate === date).length;
    const completed = userTasks.filter(
      (task) => task.plannedDate === date && task.status === "done",
    ).length;
    return {
      day: date.slice(5),
      planned,
      completed,
    };
  });

  const subjectTrend = db.subjects
    .filter((subject) => subject.userId === userId)
    .map((subject) => {
      const subjectTasks = userTasks.filter((task) => task.subjectId === subject.id);
      return {
        subject: subject.name,
        done: subjectTasks.filter((task) => task.status === "done").length,
        missed: subjectTasks.filter((task) => task.status === "missed").length,
      };
    })
    .sort((a, b) => b.missed - a.missed);

  const energyDistribution = (["deep", "light", "recovery"] as EnergyLevel[]).map((level) => ({
    energy: level,
    count: userTasks.filter((task) => task.energy === level && task.status === "done").length,
  }));

  const hourBuckets = new Map<number, number>();
  userTasks
    .filter((task) => task.completedAt)
    .forEach((task) => {
      const hour = new Date(task.completedAt!).getHours();
      hourBuckets.set(hour, (hourBuckets.get(hour) ?? 0) + 1);
    });

  let bestHour = 18;
  let maxHits = -1;
  hourBuckets.forEach((count, hour) => {
    if (count > maxHits) {
      maxHits = count;
      bestHour = hour;
    }
  });

  const avoidedSubject = subjectTrend[0]?.subject ?? "None";

  const activeDays = weekDates.filter((date) =>
    userTasks.some((task) => task.plannedDate === date && task.status === "done"),
  ).length;
  const consistency = Math.round((activeDays / 7) * 100);

  const lastTwoDays = weekDates.slice(-2);
  const crammingCount = userTasks.filter(
    (task) => task.status === "done" && lastTwoDays.includes(task.plannedDate),
  ).length;
  const weekDone = userTasks.filter(
    (task) => task.status === "done" && weekDates.includes(task.plannedDate),
  ).length;
  const crammingScore = weekDone === 0 ? 0 : Math.round((crammingCount / weekDone) * 100);

  const peerSessions = db.peerSessions.filter(
    (session) => session.userId === userId && session.status === "completed",
  );
  const peerImpact =
    peerSessions.length === 0
      ? 0
      : Math.round(
          peerSessions.reduce((acc, session) => acc + session.impactScore, 0) /
            peerSessions.length,
        );

  return {
    highlights: {
      bestStudyHour: `${bestHour}:00`,
      mostAvoidedSubject: avoidedSubject,
      consistencyScore: consistency,
      crammingScore,
      peerImpact,
    },
    narrative: [
      `You focus best around ${bestHour}:00. Protect that window for deep topics.`,
      `${avoidedSubject} is currently the most avoided subject. Break it into 25-minute chunks.`,
      `Consistency is ${consistency}%, with cramming tendency at ${crammingScore}%.`,
      `Peer sessions are contributing an average impact of ${peerImpact}/100 to your progress.`,
    ],
    charts: {
      dayChart,
      subjectTrend,
      energyDistribution,
    },
  };
}

export function getWrappedPayload(db: CampusMindDB, userId: string) {
  const user = db.users.find((entry) => entry.id === userId);
  if (!user) {
    throw new Error("User not found");
  }

  const tasks = db.tasks.filter((task) => task.userId === userId);
  const subjects = db.subjects.filter((subject) => subject.userId === userId);

  const bySubject = subjects.map((subject) => {
    const subjectTasks = tasks.filter((task) => task.subjectId === subject.id);
    const done = subjectTasks.filter((task) => task.status === "done").length;
    const missed = subjectTasks.filter((task) => task.status === "missed").length;
    return {
      subject: subject.name,
      done,
      missed,
      score: done - missed,
    };
  });

  const mostAvoidedSubject = [...bySubject].sort((a, b) => b.missed - a.missed)[0]?.subject ?? "None";
  const strongestComeback = [...bySubject].sort((a, b) => b.score - a.score)[0]?.subject ?? "None";

  const doneDates = new Set(
    tasks
      .filter((task) => task.status === "done")
      .map((task) => task.plannedDate)
      .sort((a, b) => a.localeCompare(b)),
  );

  const uniqueDoneDates = [...doneDates].sort((a, b) => a.localeCompare(b));
  let longestFocusStreak = 0;
  let currentStreak = 0;

  uniqueDoneDates.forEach((date, index) => {
    if (index === 0) {
      currentStreak = 1;
      longestFocusStreak = 1;
      return;
    }

    const previousDate = uniqueDoneDates[index - 1];
    const expectedNextDate = toDateKey(addDays(new Date(`${previousDate}T00:00:00`), 1));

    if (date === expectedNextDate) {
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }

    longestFocusStreak = Math.max(longestFocusStreak, currentStreak);
  });

  const completedSessions = db.peerSessions.filter(
    (session) => session.userId === userId && session.status === "completed",
  );
  const peerImpactScore =
    completedSessions.length === 0
      ? 0
      : Math.round(
          completedSessions.reduce((acc, session) => acc + session.impactScore, 0) /
            completedSessions.length,
        );

  const plannedTasks = tasks.length;
  const doneTasks = tasks.filter((task) => task.status === "done").length;
  const consistencyScore = plannedTasks === 0 ? 0 : Math.round((doneTasks / plannedTasks) * 100);

  return {
    student: user.name,
    semester: user.semester,
    cards: {
      mostAvoidedSubject,
      strongestComeback,
      longestFocusStreak,
      peerImpactScore,
      consistencyGrade: gradeFromScore(clamp(consistencyScore, 0, 100)),
    },
    message:
      "Your progress this semester shows resilience. Keep leaning into reflection and steady momentum.",
  };
}

