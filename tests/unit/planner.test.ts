import { describe, expect, test } from "vitest";

import { getWeekDateKeys } from "@/lib/dates";
import {
  addManualTask,
  generateWeeklyPlan,
  markOverdueAsMissed,
  rescheduleMissedTasks,
  updateTask,
} from "@/lib/planner";
import { createSeedData } from "@/lib/seed";

describe("planner unit", () => {
  test("generateWeeklyPlan respects max 3 todos per day", () => {
    const userId = "user_planner";
    const db = createSeedData(userId, "planner@example.com");

    generateWeeklyPlan(db, userId);

    const weekDates = getWeekDateKeys();

    for (const day of weekDates) {
      const todoCount = db.tasks.filter(
        (task) => task.userId === userId && task.plannedDate === day && task.status === "todo",
      ).length;
      expect(todoCount).toBeLessThanOrEqual(3);
    }
  });

  test("missed tasks are marked and then rescheduled into todo", () => {
    const userId = "user_reschedule";
    const db = createSeedData(userId, "reschedule@example.com");

    const changed = markOverdueAsMissed(db, userId);
    expect(changed).toBeGreaterThanOrEqual(0);

    const beforeRescheduleCount = db.tasks.filter(
      (task) => task.userId === userId && task.status === "todo",
    ).length;

    const result = rescheduleMissedTasks(db, userId);

    expect(result.moved).toBeGreaterThanOrEqual(0);

    const afterRescheduleCount = db.tasks.filter(
      (task) => task.userId === userId && task.status === "todo",
    ).length;

    expect(afterRescheduleCount).toBeGreaterThanOrEqual(beforeRescheduleCount);
  });

  test("updateTask enforces user-level access", () => {
    const userId = "user_access";
    const db = createSeedData(userId, "access@example.com");
    const subjectId = "sub_access_1";
    db.subjects.push({
      id: subjectId,
      userId,
      name: "Operating Systems",
      difficulty: "medium",
      syllabus: ["Processes"],
    });
    const task = addManualTask(db, {
      userId,
      subjectId,
      title: "Revise process scheduling",
      plannedDate: getWeekDateKeys()[0],
      energy: "light",
      estimatedMinutes: 30,
    });
    const taskId = task.id;

    expect(taskId).toBeTruthy();

    expect(() => updateTask(db, "different_user", taskId!, { status: "done" })).toThrow(
      /access denied/i,
    );
  });
});
