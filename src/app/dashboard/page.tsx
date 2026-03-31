"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ActivityFeed } from "@/components/ActivityFeed";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { AppShell } from "@/components/AppShell";
import { BadgeCollection } from "@/components/BadgeCollection";
import { GuidedEmptyState } from "@/components/GuidedEmptyState";
import { SectionCard } from "@/components/SectionCard";
import { useOnboardingGate } from "@/hooks/useOnboardingGate";
import { apiGet, apiSend } from "@/lib/client-api";

type DashboardPayload = {
  user: {
    id: string;
    name: string;
    fieldOfStudy?: string;
    degree?: string;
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
  nextMilestone: null | {
    code: string;
    title: string;
    description: string;
    current: number;
    target: number;
    remaining: number;
    progressPercent: number;
  };
  badges: Array<{
    code: string;
    name: string;
    description: string | null;
    earnedAt: string;
  }>;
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
};

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (total % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export default function DashboardPage() {
  const { user, loading: gateLoading, isAllowed } = useOnboardingGate("protected");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [sessionDuration, setSessionDuration] = useState(50);
  const [celebration, setCelebration] = useState<"" | "task" | "session">("");
  const timerInitializedRef = useRef(false);
  const sessionDurationInitializedRef = useRef(false);

  const loadDashboard = useCallback(async () => {
    try {
      setError("");
      setLoading(true);
      const payload = await apiGet<DashboardPayload>("/api/dashboard");
      setData(payload);
      setNotice("");

      const defaultFocusMinutes = payload.quickStart.focusTimerMinutes ?? 50;

      if (!timerInitializedRef.current) {
        setTimerSeconds(defaultFocusMinutes * 60);
        timerInitializedRef.current = true;
      }

      if (!sessionDurationInitializedRef.current) {
        setSessionDuration(defaultFocusMinutes);
        sessionDurationInitializedRef.current = true;
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAllowed || !user) return;
    void loadDashboard();
  }, [isAllowed, user, loadDashboard]);

  useEffect(() => {
    if (!timerRunning) {
      return;
    }

    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!celebration) {
      return;
    }

    const timeoutId = window.setTimeout(() => setCelebration(""), 1800);
    return () => window.clearTimeout(timeoutId);
  }, [celebration]);

  const completionText = useMemo(() => {
    if (!data) return "0%";
    return `${data.weeklySnapshot.completionRate}%`;
  }, [data]);

  const markDone = async (taskId: string) => {
    await apiSend(`/api/tasks/${taskId}`, "PATCH", { status: "done" });
    setCelebration("task");
    await loadDashboard();
  };

  const startTimer = () => {
    if (timerSeconds <= 0) {
      setTimerSeconds((data?.quickStart.focusTimerMinutes ?? 50) * 60);
    }
    setTimerRunning(true);
  };

  const pauseTimer = () => {
    setTimerRunning(false);
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setTimerSeconds((data?.quickStart.focusTimerMinutes ?? 50) * 60);
  };

  const logStudySession = async () => {
    try {
      setError("");
      setNotice("");
      await apiSend("/api/study-sessions", "POST", { durationMinutes: sessionDuration });
      setNotice(`Logged ${sessionDuration}-minute study session.`);
      setCelebration("session");
      await loadDashboard();
    } catch (sessionError) {
      setError(sessionError instanceof Error ? sessionError.message : "Could not log study session.");
    }
  };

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

  const hasTodayFocus = (data?.todayFocus.length ?? 0) > 0;
  const celebrationClass = celebration ? "cm-soft-pulse" : "";

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Today&apos;s command center</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-900">
            {data?.user ? `${data.user.name}, here is your calm focus plan` : "Dashboard"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {data?.user
              ? `${data.user.fieldOfStudy ?? data.user.degree ?? "Program"} | ${data.user.semester}`
              : "Loading your context..."}
          </p>
        </header>

        {loading ? (
          <div className="cm-status-banner cm-animate-in" data-tone="info">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Refreshing your workspace</p>
              <p className="mt-1 text-sm text-slate-600">Pulling the latest planner, streak, and peer activity.</p>
            </div>
          </div>
        ) : null}
        {error ? (
          <div className="cm-status-banner" data-tone="error">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Something needs another try</p>
              <p className="mt-1 text-sm text-slate-600">{error}</p>
            </div>
          </div>
        ) : null}
        {notice ? (
          <div className="cm-status-banner cm-animate-in" data-tone="success">
            <div>
              <p className="text-sm font-semibold text-[#2d2943]">Progress saved</p>
              <p className="mt-1 text-sm text-slate-600">{notice}</p>
            </div>
          </div>
        ) : null}

        {data ? (
          <>
            {data.welcome.show ? (
              <SectionCard
                title="Welcome to your calm workspace"
                subtitle="CampusMind stays focused on four things: plan, focus, connect, and reflect."
                className="cm-animate-in"
              >
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {data.welcome.sections.map((section) => (
                    <article
                      key={section.title}
                      className="cm-list-card"
                    >
                      <p className="text-sm font-semibold text-[#2d2943]">{section.title}</p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">{section.description}</p>
                      <Link
                        href={section.ctaHref}
                        className="mt-4 inline-flex rounded-full bg-[#e68458] px-4 py-2 text-sm font-semibold text-white"
                      >
                        {section.ctaLabel}
                      </Link>
                    </article>
                  ))}
                </div>
              </SectionCard>
            ) : null}

            <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr_1fr]">
              <SectionCard
                title="Today's focus plan"
                subtitle={data.energySuggestion.message}
                className="cm-animate-in"
              >
                {hasTodayFocus ? (
                  <div className="grid gap-3">
                    <div className="flex flex-wrap gap-2">
                      <span className="cm-chip" data-tone="accent">
                        {data.energySuggestion.level} energy
                      </span>
                      <span className="cm-chip" data-tone="soft">
                        Best window {data.energySuggestion.recommendedWindow}
                      </span>
                    </div>
                    <div className="grid gap-2">
                      {data.todayFocus.map((task, index) => (
                        <article
                          key={task.id}
                          className="cm-list-card flex items-start justify-between gap-3"
                        >
                          <div>
                            <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">
                              Focus block {index + 1}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-[#2d2943]">{task.title}</p>
                            <p className="text-xs text-slate-500">
                              {task.subject} • {task.energy} • {task.minutes} minutes
                            </p>
                          </div>
                          <button
                            onClick={() => void markDone(task.id)}
                            className="rounded-full bg-[#e68458] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Mark done
                          </button>
                        </article>
                      ))}
                    </div>
                  </div>
                ) : (
                  <GuidedEmptyState
                    title="No focus blocks for today yet"
                    description="Start with one clear task and a short study session. CampusMind will build from there."
                    actions={[
                      {
                        label: "Create your first task",
                        href: "/planner",
                      },
                      {
                        label: "Auto-plan week",
                        onClick: () =>
                          void apiSend("/api/planner/autoplan", "POST", {}).then(() => loadDashboard()),
                      },
                    ]}
                  />
                )}
              </SectionCard>

              <SectionCard title="This week momentum" subtitle={data.momentum.streakLabel} className="cm-animate-in">
                <p className="text-sm leading-7 text-slate-600">{data.momentum.summary}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  <div className="cm-stat-panel">
                    <p className="cm-stat-panel-label">Completed</p>
                    <p className="mt-1 text-2xl font-semibold text-[#d97249]">
                      <AnimatedNumber value={data.weeklySnapshot.completed} />
                    </p>
                  </div>
                  <div className="cm-stat-panel">
                    <p className="cm-stat-panel-label">Peer support</p>
                    <p className="mt-1 text-2xl font-semibold text-[#d97249]">
                      <AnimatedNumber value={data.momentum.peerSessions} />
                    </p>
                  </div>
                </div>
              </SectionCard>

              <SectionCard title="Upcoming deadline risk" subtitle={data.deadlineRisk.label} className="cm-animate-in">
                <p
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                    data.deadlineRisk.level === "high"
                      ? "bg-[#ffe2d4] text-[#cc6f45]"
                      : data.deadlineRisk.level === "medium"
                        ? "bg-[#fff0df] text-[#c67c47]"
                        : "bg-[#f7eee7] text-[#8c705b]"
                  }`}
                >
                  {data.deadlineRisk.count} active signals
                </p>
                <p className="mt-3 text-sm leading-7 text-slate-600">{data.deadlineRisk.description}</p>
                {data.behindSchedule.active ? (
                  <button
                    onClick={() =>
                      void apiSend("/api/planner/rebalance", "POST", {}).then(() => loadDashboard())
                    }
                    className="mt-4 rounded-full bg-[#103c35] px-5 py-2 text-sm font-semibold text-white"
                  >
                    Rebalance schedule
                  </button>
                ) : null}
              </SectionCard>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <SectionCard
                title="XP and Level"
                subtitle="Auto-updated from tasks and sessions"
                className={`${celebrationClass} cm-animate-in`}
              >
                <p className="text-3xl font-semibold text-[#0e6f62]">
                  Lv <AnimatedNumber value={data.gamification.level} />
                </p>
                <p className="mt-1 text-sm text-slate-700">{data.gamification.xp} XP total</p>
                <div className="mt-2 h-2 rounded-full bg-slate-200">
                  <div
                    className="h-2 rounded-full bg-[#0e6f62]"
                    style={{ width: `${data.gamification.progressPercent}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {data.gamification.xpToNextLevel} XP to level {data.gamification.level + 1}
                </p>
                {data.nextMilestone ? (
                  <div className="mt-4 rounded-[20px] border border-[#f0ddd0] bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Next reward</p>
                    <p className="mt-1 text-sm font-semibold text-[#2d2943]">{data.nextMilestone.title}</p>
                    <p className="text-xs text-slate-500">{data.nextMilestone.description}</p>
                    <div className="mt-2 h-2 rounded-full bg-slate-200">
                      <div
                        className="h-2 rounded-full bg-[#e68458]"
                        style={{ width: `${data.nextMilestone.progressPercent}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {data.nextMilestone.current}/{data.nextMilestone.target} complete
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-[#cf744b]">
                      {data.nextMilestone.remaining} more to unlock this milestone.
                    </p>
                  </div>
                ) : null}
              </SectionCard>

              <SectionCard title="Progress" subtitle="This week completion" className="cm-animate-in">
                <p className="text-3xl font-semibold text-[#0e6f62]">{completionText}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {data.weeklySnapshot.completed}/{data.weeklySnapshot.planned} tasks completed
                </p>
              </SectionCard>

              <SectionCard title="Streak" subtitle="Consecutive active days" className={`${celebrationClass} cm-animate-in`}>
                <p className="text-3xl font-semibold text-[#0e6f62]">
                  <AnimatedNumber value={data.weeklySnapshot.streak} />
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {data.weeklySnapshot.streak >= 5
                    ? "Your routine is holding. Protect it with one solid session today."
                    : "Momentum is building. One focused block keeps the streak alive."}
                </p>
              </SectionCard>

              <SectionCard title="Focus timer" subtitle="Quick start from your preferred session length" className="cm-animate-in">
                <p className="text-3xl font-semibold text-[#103c35]">{formatSeconds(timerSeconds)}</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <button
                    onClick={startTimer}
                    className="inline-flex h-10 w-full items-center justify-center whitespace-nowrap rounded-md bg-[#0e6f62] px-2 text-center text-sm font-semibold text-white"
                  >
                    Start
                  </button>
                  <button
                    onClick={pauseTimer}
                    className="inline-flex h-10 w-full items-center justify-center whitespace-nowrap rounded-md border border-slate-300 px-2 text-center text-sm font-semibold"
                  >
                    Pause
                  </button>
                  <button
                    onClick={resetTimer}
                    className="inline-flex h-10 w-full items-center justify-center whitespace-nowrap rounded-md border border-slate-300 px-2 text-center text-sm font-semibold"
                  >
                    Reset
                  </button>
                </div>
                <div className="mt-3 border-t border-slate-200 pt-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Log Study Session
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    <select
                      value={sessionDuration}
                      onChange={(event) => setSessionDuration(Number(event.target.value))}
                      className="h-10 w-full rounded-md border border-slate-300 px-2 text-sm"
                    >
                      {[25, 50, 75, 90].map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes} min
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => void logStudySession()}
                      className="inline-flex h-10 w-full items-center justify-center rounded-md bg-[#103c35] px-3 text-sm font-semibold text-white"
                    >
                      Log Session
                    </button>
                  </div>
                </div>
              </SectionCard>

              <SectionCard title="Find a peer" subtitle="Need help right now?" className="cm-animate-in">
                <Link
                  href={data.quickStart.findPeerPath}
                  className="inline-flex rounded-full bg-[#103c35] px-4 py-2 text-sm font-semibold text-white"
                >
                  Find a peer
                </Link>
                <div className="mt-4 rounded-[20px] border border-[#f0ddd0] bg-white/80 p-3">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Best subject this week</p>
                  <p className="mt-1 text-sm font-semibold text-[#2d2943]">{data.subjectPulse.bestSubject}</p>
                  <p className="text-xs text-slate-500">{data.subjectPulse.bestMinutes} focused minutes logged recently</p>
                </div>
              </SectionCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard
                title="Quick actions"
                subtitle="Move the day forward without hunting through menus."
                className="cm-animate-in"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Link href="/planner" className="rounded-[22px] border border-[#f0ddd0] bg-white/85 px-4 py-4 text-sm font-semibold text-[#2d2943]">
                    Add Task
                  </Link>
                  <button
                    onClick={startTimer}
                    className="rounded-[22px] border border-[#f0ddd0] bg-white/85 px-4 py-4 text-left text-sm font-semibold text-[#2d2943]"
                  >
                    Start Focus Session
                  </button>
                  <Link href="/peer-exchange" className="rounded-[22px] border border-[#f0ddd0] bg-white/85 px-4 py-4 text-sm font-semibold text-[#2d2943]">
                    Find Peer
                  </Link>
                  <Link href="/insights" className="rounded-[22px] border border-[#f0ddd0] bg-white/85 px-4 py-4 text-sm font-semibold text-[#2d2943]">
                    View Insights
                  </Link>
                </div>
                <p className="mt-4 text-xs leading-6 text-slate-500">
                  Start with the move that gives today the most clarity: plan, focus, connect, or reflect.
                </p>
              </SectionCard>

              <SectionCard title="Recent activity" subtitle="A quick read on what has moved lately." className="cm-animate-in">
                <ActivityFeed items={data.recentActivity} />
              </SectionCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
              <SectionCard
                title="Today&apos;s tasks"
                subtitle="From your planner"
                actions={
                  <button
                    onClick={() => void loadDashboard()}
                    className="rounded-md border border-slate-300 px-3 py-1 text-xs"
                  >
                    Refresh
                  </button>
                }
                className="cm-animate-in"
              >
                {data.todayFocus.length === 0 ? (
                  <GuidedEmptyState
                    title="No tasks planned for today"
                    description="A small plan beats a blank dashboard. Add one task or let the planner distribute your week."
                    actions={[
                      {
                        label: "Create your first task",
                        href: "/planner",
                      },
                      {
                        label: "Auto-plan week",
                        onClick: () =>
                          void apiSend("/api/planner/autoplan", "POST", {}).then(() => loadDashboard()),
                      },
                    ]}
                  />
                ) : (
                  <ul className="grid gap-2">
                    {data.todayFocus.map((task) => (
                      <li key={task.id} className="cm-list-card">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium text-slate-900">{task.title}</p>
                            <p className="text-xs text-slate-500">
                              {task.subject} • {task.energy} • {task.minutes} min
                            </p>
                          </div>
                          <button
                            onClick={() => void markDone(task.id)}
                            className="rounded-md bg-[#0e6f62] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Mark done
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title="Upcoming deadlines and exams" subtitle="Stay ahead with calm pacing" className="cm-animate-in">
                {data.upcoming.length === 0 ? (
                  <GuidedEmptyState
                    title="No deadlines logged yet"
                    description="Capture upcoming due dates in the planner so CampusMind can pace your week around them."
                    actions={[{ label: "Create your first task", href: "/planner" }]}
                  />
                ) : (
                  <ul className="grid gap-2">
                    {data.upcoming.map((item) => (
                      <li key={item.id} className="cm-list-card">
                        <p className="font-medium text-slate-900">{item.label}</p>
                        <p className="text-xs text-slate-500">
                          {item.subject} • {item.date}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <SectionCard
                title="Achievement shelf"
                subtitle="Subtle milestones that show your rhythm is compounding."
                className="cm-animate-in"
              >
                <BadgeCollection badges={data.badges} compact />
              </SectionCard>

              <SectionCard
                title="Needs attention"
                subtitle={data.subjectPulse.needsAttention}
                className="cm-animate-in"
              >
                <p className="text-sm leading-7 text-slate-600">{data.subjectPulse.needsAttentionReason}</p>
                <p
                  className={`mt-4 rounded-xl px-4 py-3 text-sm ${
                    data.behindSchedule.active
                      ? "bg-amber-50 text-amber-700"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {data.behindSchedule.message}
                </p>
              </SectionCard>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

