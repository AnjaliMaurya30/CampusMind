"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { GuidedEmptyState } from "@/components/GuidedEmptyState";
import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";
import { useOnboardingGate } from "@/hooks/useOnboardingGate";
import { apiGet, apiSend } from "@/lib/client-api";

type PlannerTask = {
  id: string;
  title: string;
  status: "todo" | "doing" | "done" | "skipped";
  priority: number;
  priorityLabel: "low" | "medium" | "high";
  difficulty: "easy" | "moderate" | "hard";
  estimatedMinutes: number;
  dueDate: string | null;
  plannedFor: string | null;
  orderInDay: number | null;
  completedAt: string | null;
  subjectName: string | null;
  reasons: string[];
};

type PlannerPayload = {
  weekDates: string[];
  profile: {
    dailyStudyHours: number;
    preferredStudyTime: "morning" | "afternoon" | "evening" | null;
  };
  subjects: Array<{ id: string; name: string }>;
  tasksByDate: Array<{
    date: string;
    capacityMinutes: number;
    scheduledMinutes: number;
    remainingMinutes: number;
    tasks: PlannerTask[];
  }>;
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

type ActionResponse = {
  summary: {
    assignedCount: number;
    unscheduledCount: number;
    movedFromPastCount: number;
  };
  planner: PlannerPayload;
};

type TaskDraft = {
  priority: number;
  difficulty: "easy" | "moderate" | "hard";
  estimatedMinutes: number;
  plannedFor: string;
  dueDate: string;
};

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

const priorityOptionLabel = (value: number) =>
  value >= 4 ? `Priority ${value} • High` : value <= 2 ? `Priority ${value} • Low` : `Priority ${value} • Medium`;

export default function PlannerPage() {
  const { user, loading: gateLoading, isAllowed } = useOnboardingGate("protected");
  const [data, setData] = useState<PlannerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState(3);
  const [difficulty, setDifficulty] = useState<"easy" | "moderate" | "hard">("moderate");
  const [estimatedMinutes, setEstimatedMinutes] = useState(50);
  const [plannedFor, setPlannedFor] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [taskDrafts, setTaskDrafts] = useState<Record<string, TaskDraft>>({});

  const loadPlanner = useCallback(async () => {
    try {
      setLoading(true);
      const payload = await apiGet<PlannerPayload>("/api/planner");
      setData(payload);
      setError("");
      setActionMessage("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load planner");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAllowed || !user) return;
    void loadPlanner();
  }, [isAllowed, user, loadPlanner]);

  useEffect(() => {
    if (!isAllowed || !user) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void loadPlanner();
    }, 10000);

    return () => window.clearInterval(intervalId);
  }, [isAllowed, loadPlanner, user]);

  useEffect(() => {
    if (!data) return;
    setTaskDrafts((current) => {
      const nextDrafts: Record<string, TaskDraft> = { ...current };
      let changed = false;

      for (const day of data.tasksByDate) {
        for (const task of day.tasks) {
          if (nextDrafts[task.id]) continue;
          nextDrafts[task.id] = {
            priority: task.priority,
            difficulty: task.difficulty,
            estimatedMinutes: task.estimatedMinutes,
            plannedFor: task.plannedFor ?? "",
            dueDate: task.dueDate ?? "",
          };
          changed = true;
        }
      }

      return changed ? nextDrafts : current;
    });
  }, [data]);

  const applyTaskStatus = async (
    taskId: string,
    status: "todo" | "doing" | "done" | "skipped",
  ) => {
    await apiSend(`/api/tasks/${taskId}`, "PATCH", { status });
    await loadPlanner();
  };

  const runAutoplan = async () => {
    const payload = await apiSend<ActionResponse>("/api/planner/autoplan", "POST", {});
    setData(payload.planner);
    setActionMessage(
      `Auto-plan complete: ${payload.summary.assignedCount} tasks placed, ${payload.summary.unscheduledCount} unscheduled.`,
    );
  };

  const rebalance = async () => {
    const payload = await apiSend<ActionResponse>("/api/planner/rebalance", "POST", {});
    setData(payload.planner);
    setActionMessage(
      `Rebalanced: ${payload.summary.movedFromPastCount} missed tasks moved forward.`,
    );
  };

  const addTask = async (event: FormEvent) => {
    event.preventDefault();
    if (!title) {
      return;
    }

    await apiSend("/api/planner/tasks", "POST", {
      title,
      priority,
      difficulty,
      estimatedMinutes,
      plannedFor: plannedFor || null,
      dueDate: dueDate || null,
    });

    setTitle("");
    setPriority(3);
    setDifficulty("moderate");
    setEstimatedMinutes(50);
    setPlannedFor("");
    setDueDate("");
    await loadPlanner();
  };

  const updateTaskDraft = (taskId: string, patch: Partial<TaskDraft>) => {
    setTaskDrafts((current) => ({
      ...current,
      [taskId]: {
        ...current[taskId],
        ...patch,
      },
    }));
  };

  const saveTaskDetails = async (taskId: string) => {
    const draft = taskDrafts[taskId];
    if (!draft) return;

    await apiSend(`/api/tasks/${taskId}`, "PATCH", {
      priority: draft.priority,
      difficulty: draft.difficulty,
      estimatedMinutes: draft.estimatedMinutes,
      plannedFor: draft.plannedFor || null,
      dueDate: draft.dueDate || null,
    });

    await loadPlanner();
  };

  const completionRate = useMemo(() => {
    if (!data || data.summary.totalScheduled === 0) {
      return 0;
    }

    return Math.round((data.summary.totalCompleted / data.summary.totalScheduled) * 100);
  }, [data]);

  if (gateLoading) {
    return (
      <AppShell>
        <SectionCard title="Checking access" subtitle="Confirming your onboarding status...">
          <p className="text-sm text-slate-600">Please wait.</p>
        </SectionCard>
      </AppShell>
    );
  }

  if (!isAllowed) {
    return (
      <AppShell>
        <SectionCard title="Redirecting" subtitle="Taking you to onboarding...">
          <p className="text-sm text-slate-600">Please wait.</p>
        </SectionCard>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Adaptive planning</p>
          <h1 className="text-3xl font-semibold">Smart Weekly Planner</h1>
          <p className="mt-2 text-sm text-slate-600">
            Auto-schedules across the next 7 days using urgency, due dates, and your daily study-hour capacity.
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-3">
          <SectionCard title="Completion" subtitle="Current 7-day progress">
            <p className="text-3xl font-semibold text-[#0e6f62]">{completionRate}%</p>
            <p className="mt-1 text-sm text-slate-600">
              {data?.summary.totalCompleted ?? 0}/{data?.summary.totalScheduled ?? 0} tasks done
            </p>
          </SectionCard>
          <SectionCard title="Pending" subtitle="Todo + doing tasks in the 7-day window">
            <p className="text-3xl font-semibold text-[#d97757]">{data?.summary.totalPending ?? 0}</p>
            <p className="mt-1 text-sm text-slate-600">
              Unscheduled: {data?.summary.unscheduledPending ?? 0}
            </p>
          </SectionCard>
          <SectionCard title="Capacity" subtitle="From profile daily_study_hours">
            <p className="text-3xl font-semibold text-[#103c35]">
              {data?.profile.dailyStudyHours ?? 3}h/day
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {(data?.profile.dailyStudyHours ?? 3) * 60} minutes/day
            </p>
          </SectionCard>
        </div>

        {data?.recommendations?.length ? (
          <SectionCard title="Planner recommendations" subtitle="A few practical nudges from this week's schedule.">
            <div className="grid gap-3 md:grid-cols-2">
              {data.recommendations.map((tip) => (
                <article key={tip} className="cm-list-card">
                  <p className="text-sm leading-7 text-slate-700">{tip}</p>
                </article>
              ))}
            </div>
          </SectionCard>
        ) : null}

        <SectionCard title="Planner actions" subtitle="Run scheduling and rebalance missed tasks.">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void runAutoplan()}
              className="rounded-full bg-[#103c35] px-5 py-2 text-sm font-semibold text-white"
            >
              Auto-plan week
            </button>
            <button
              onClick={() => void rebalance()}
              className="rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700"
            >
              Rebalance schedule
            </button>
          </div>
          {actionMessage ? (
            <div className="cm-status-banner mt-4" data-tone="success">
              <div>
                <p className="text-sm font-semibold text-[#2d2943]">Schedule updated</p>
                <p className="mt-1 text-sm text-slate-600">{actionMessage}</p>
              </div>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard title="Create task" subtitle="Set plan date (where it appears) and due date (deadline).">
          <form className="grid gap-3 md:grid-cols-7" onSubmit={addTask}>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Task title"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
            />
            <select
              value={priority}
              onChange={(event) => setPriority(Number(event.target.value))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {[1, 2, 3, 4, 5].map((option) => (
                <option key={option} value={option}>
                  {priorityOptionLabel(option)}
                </option>
              ))}
            </select>
            <select
              value={difficulty}
              onChange={(event) =>
                setDifficulty(event.target.value as "easy" | "moderate" | "hard")
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="easy">Easy</option>
              <option value="moderate">Moderate</option>
              <option value="hard">Hard</option>
            </select>
            <select
              value={estimatedMinutes}
              onChange={(event) => setEstimatedMinutes(Number(event.target.value))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {[25, 50, 75, 90].map((mins) => (
                <option key={mins} value={mins}>
                  {mins} min
                </option>
              ))}
            </select>
            <input
              type="date"
              value={plannedFor}
              onChange={(event) => setPlannedFor(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              title="Planned for"
            />
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              title="Due date"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0e6f62] px-3 py-2 text-sm font-semibold text-white md:col-span-7 md:w-fit"
            >
              Save task
            </button>
          </form>
        </SectionCard>

        {loading ? (
          <div className="cm-status-banner cm-animate-in" data-tone="info">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Rebuilding your week</p>
              <p className="mt-1 text-sm text-slate-600">Checking dates, capacity, and task pressure.</p>
            </div>
          </div>
        ) : null}
        {error ? (
          <div className="cm-status-banner" data-tone="error">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Planner update failed</p>
              <p className="mt-1 text-sm text-slate-600">{error}</p>
            </div>
          </div>
        ) : null}

        {data ? (
          <>
            <div className="grid gap-4 lg:grid-cols-3">
              <SectionCard title="Overdue" subtitle="Clear these first to reduce schedule drag.">
                {data.groups.overdue.length === 0 ? (
                  <p className="text-sm text-slate-500">Nothing overdue.</p>
                ) : (
                  <ul className="grid gap-2">
                    {data.groups.overdue.map((task) => (
                      <li key={`overdue-${task.id}`} className="rounded-[20px] border border-[#f0ddd0] bg-white/85 p-3">
                        <p className="text-sm font-semibold text-[#2d2943]">{task.title}</p>
                        <p className="text-xs text-slate-500">
                          {task.subjectName ?? "General"} • Due {task.dueDate ?? "-"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title="Due soon" subtitle="Tasks that need your next focused block.">
                {data.groups.dueSoon.length === 0 ? (
                  <p className="text-sm text-slate-500">Nothing urgent in the next few days.</p>
                ) : (
                  <ul className="grid gap-2">
                    {data.groups.dueSoon.map((task) => (
                      <li key={`soon-${task.id}`} className="rounded-[20px] border border-[#f0ddd0] bg-white/85 p-3">
                        <p className="text-sm font-semibold text-[#2d2943]">{task.title}</p>
                        <p className="text-xs text-slate-500">
                          {task.subjectName ?? "General"} • {task.priorityLabel} priority • Due {task.dueDate ?? "-"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title="Recently completed" subtitle="A visible record of momentum.">
                {data.groups.completed.length === 0 ? (
                  <p className="text-sm text-slate-500">Your finished tasks will stack here once the week gets moving.</p>
                ) : (
                  <ul className="grid gap-2">
                    {data.groups.completed.map((task) => (
                      <li key={`done-${task.id}`} className="rounded-[20px] border border-[#f0ddd0] bg-white/85 p-3">
                        <p className="text-sm font-semibold text-[#2d2943]">{task.title}</p>
                        <p className="text-xs text-slate-500">
                          {task.subjectName ?? "General"} • done {task.completedAt ? new Date(task.completedAt).toLocaleDateString() : "recently"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>

            <SectionCard
              title="Week view"
              subtitle="Today to next 6 days, grouped by planned_for and sorted by order_in_day."
            >
              {data.tasksByDate.every((day) => day.tasks.length === 0) ? (
                <GuidedEmptyState
                  title="Your week is still open"
                  description="Start with one or two tasks, then let auto-plan distribute them according to urgency and capacity."
                  actions={[
                    { label: "Create your first task", onClick: () => document.querySelector("input[placeholder='Task title']")?.scrollIntoView({ behavior: "smooth", block: "center" }) },
                    { label: "Auto-plan week", onClick: () => void runAutoplan() },
                  ]}
                />
              ) : (
                <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-7">
                  {data.tasksByDate.map((day) => (
                    <article
                      key={day.date}
                      className="min-w-[220px] rounded-[24px] border border-slate-200 bg-slate-50/60 p-3 shadow-[0_14px_35px_rgba(223,136,92,0.04)]"
                    >
                      <header className="mb-3">
                        <p className="text-sm font-semibold text-slate-800">{dayLabel(day.date)}</p>
                        <p className="text-xs text-slate-500">
                          {day.scheduledMinutes}/{day.capacityMinutes} min planned
                        </p>
                        <p className="text-xs text-slate-500">{day.remainingMinutes} min free</p>
                      </header>

                      <div className="grid gap-2">
                        {day.tasks.length === 0 ? (
                          <p className="rounded-[18px] bg-white p-3 text-xs text-slate-500">
                            No tasks scheduled. This day still has room for a lighter block.
                          </p>
                        ) : (
                          day.tasks.map((task) => (
                            <div key={task.id} className="rounded-[18px] bg-white p-3 text-xs shadow-[0_10px_25px_rgba(223,136,92,0.06)]">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-medium text-slate-900">{task.title}</p>
                                  <p className="text-[11px] text-slate-500">{task.subjectName ?? "General"}</p>
                                </div>
                                {task.dueDate ? (
                                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] text-amber-700">
                                    Due {task.dueDate}
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-slate-500">
                                {task.priorityLabel} priority • {task.difficulty} • {task.estimatedMinutes}m • {task.status}
                              </p>
                              {task.reasons.length > 0 ? (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {task.reasons.map((reason) => (
                                    <span
                                      key={`${task.id}-${reason}`}
                                      className="rounded-full bg-[#fff1e7] px-2 py-0.5 text-[11px] text-[#cf744b]"
                                    >
                                      {reason}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                              <div className="mt-2 flex flex-wrap gap-1">
                                <button
                                  onClick={() => void applyTaskStatus(task.id, "done")}
                                  className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-700"
                                >
                                  Done
                                </button>
                                <button
                                  onClick={() => void applyTaskStatus(task.id, "doing")}
                                  className="rounded bg-blue-100 px-2 py-0.5 text-[11px] text-blue-700"
                                >
                                  Doing
                                </button>
                                <button
                                  onClick={() => void applyTaskStatus(task.id, "todo")}
                                  className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                                >
                                  Todo
                                </button>
                                <button
                                  onClick={() => void applyTaskStatus(task.id, "skipped")}
                                  className="rounded bg-rose-100 px-2 py-0.5 text-[11px] text-rose-700"
                                >
                                  Skip
                                </button>
                              </div>

                              <div className="mt-2 grid gap-1 rounded-md border border-slate-200 p-2">
                                <p className="text-[11px] font-semibold text-slate-600">Edit details</p>
                                <div className="grid grid-cols-2 gap-1">
                                  <select
                                    value={taskDrafts[task.id]?.priority ?? task.priority}
                                    onChange={(event) =>
                                      updateTaskDraft(task.id, {
                                        priority: Number(event.target.value),
                                      })
                                    }
                                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                                  >
                                    {[1, 2, 3, 4, 5].map((option) => (
                                      <option key={option} value={option}>
                                        P{option}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={taskDrafts[task.id]?.difficulty ?? task.difficulty}
                                    onChange={(event) =>
                                      updateTaskDraft(task.id, {
                                        difficulty: event.target.value as
                                          | "easy"
                                          | "moderate"
                                          | "hard",
                                      })
                                    }
                                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                                  >
                                    <option value="easy">easy</option>
                                    <option value="moderate">moderate</option>
                                    <option value="hard">hard</option>
                                  </select>
                                  <select
                                    value={
                                      taskDrafts[task.id]?.estimatedMinutes ?? task.estimatedMinutes
                                    }
                                    onChange={(event) =>
                                      updateTaskDraft(task.id, {
                                        estimatedMinutes: Number(event.target.value),
                                      })
                                    }
                                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                                  >
                                    {[25, 50, 75, 90].map((mins) => (
                                      <option key={mins} value={mins}>
                                        {mins}m
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="date"
                                    value={taskDrafts[task.id]?.plannedFor ?? task.plannedFor ?? ""}
                                    onChange={(event) =>
                                      updateTaskDraft(task.id, { plannedFor: event.target.value })
                                    }
                                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                                    title="Planned for"
                                  />
                                  <input
                                    type="date"
                                    value={taskDrafts[task.id]?.dueDate ?? task.dueDate ?? ""}
                                    onChange={(event) =>
                                      updateTaskDraft(task.id, { dueDate: event.target.value })
                                    }
                                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                                    title="Due date"
                                  />
                                </div>
                                <button
                                  onClick={() => void saveTaskDetails(task.id)}
                                  className="rounded bg-[#103c35] px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Save changes
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </SectionCard>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}


