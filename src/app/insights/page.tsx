import { redirect } from "next/navigation";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { AppShell } from "@/components/AppShell";
import { BadgeCollection } from "@/components/BadgeCollection";
import { InsightsAdvancedCharts } from "@/components/insights/InsightsAdvancedCharts";
import { SectionCard } from "@/components/SectionCard";
import { getInsightsAnalytics } from "@/lib/insights-analytics";
import { createServerSupabaseForToken, getServerSessionUser } from "@/lib/supabase/server";

function formatPercent(value: number): string {
  const rounded = Number(value.toFixed(1));
  if (rounded > 0) return `+${rounded}%`;
  return `${rounded}%`;
}

export default async function InsightsPage() {
  const { user, accessToken } = await getServerSessionUser();
  if (!user || !accessToken) {
    redirect("/auth/signin");
  }

  const supabase = createServerSupabaseForToken(accessToken);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, onboarding_completed")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    redirect("/auth/signin");
  }

  const role = String(profile.role ?? "student");
  const onboardingCompleted = Boolean(profile.onboarding_completed);

  if (role === "admin") {
    redirect("/admin");
  }

  if (!onboardingCompleted) {
    redirect("/onboarding");
  }

  const [analytics, badgesRes] = await Promise.all([
    getInsightsAnalytics(supabase, user.id),
    supabase
      .from("user_badges")
      .select("earned_at, badges(code, name, description)")
      .eq("user_id", user.id)
      .order("earned_at", { ascending: false }),
  ]);

  const badges = (badgesRes.data ?? [])
    .map((row) => {
      const badge = Array.isArray(row.badges) ? row.badges[0] : row.badges;
      return {
        code: String(badge?.code ?? ""),
        name: String(badge?.name ?? "Badge"),
        description:
          badge?.description == null || String(badge.description).trim() === ""
            ? "Milestone unlocked."
            : String(badge.description),
        earnedAt: String(row.earned_at ?? ""),
      };
    })
    .filter((badge) => badge.code);

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Patterns and reflection</p>
          <h1 className="text-3xl font-semibold">Academic Insight Engine</h1>
          <p className="mt-2 text-sm text-slate-600">
            Weekly patterns and recommendations based on your real planner, task, and session history.
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-4">
          <SectionCard title="This Week Minutes">
            <p className="text-3xl font-semibold text-[#0e6f62]">
              <AnimatedNumber value={analytics.minutesThisWeek} />
            </p>
          </SectionCard>
          <SectionCard title="Last Week Minutes">
            <p className="text-3xl font-semibold text-slate-900">
              <AnimatedNumber value={analytics.minutesLastWeek} />
            </p>
          </SectionCard>
          <SectionCard title="% Change">
            <p
              className={`text-3xl font-semibold ${
                analytics.percentChange >= 0 ? "text-[#0e6f62]" : "text-[#d97757]"
              }`}
            >
              {formatPercent(analytics.percentChange)}
            </p>
          </SectionCard>
          <SectionCard title="Current Streak">
            <p className="text-3xl font-semibold text-[#0e6f62]">
              <AnimatedNumber value={analytics.currentStreak} />
            </p>
            <p className="mt-1 text-xs text-slate-500">Longest: {analytics.longestStreak} days</p>
          </SectionCard>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
          <SectionCard
            title="Insight highlights"
            subtitle="High-signal patterns the engine found in your sessions and task history."
          >
            <div className="mb-4 flex flex-wrap gap-2">
              <span className="cm-chip" data-tone="accent">Live study data</span>
              <span className="cm-chip" data-tone="soft">Weekly rhythm</span>
              <span className="cm-chip" data-tone="soft">Task + session blend</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <article className="cm-list-card">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">Best focus window</p>
                <p className="mt-2 text-xl font-semibold capitalize text-[#2d2943]">
                  {analytics.bestFocusWindow}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Your strongest sessions cluster here more than any other time block.
                </p>
              </article>
              <article className="cm-list-card">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">Busiest study day</p>
                <p className="mt-2 text-xl font-semibold text-[#2d2943]">{analytics.busiestDay}</p>
                <p className="mt-1 text-sm text-slate-600">
                  Your weakest day is {analytics.weakestDay}. That is the best place to add a short recovery block.
                </p>
              </article>
              <article className="cm-list-card">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">Consistency pulse</p>
                <p className="mt-2 text-sm leading-7 text-slate-600">{analytics.consistencySummary}</p>
              </article>
              <article className="cm-list-card">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">Completed this week</p>
                <p className="mt-2 text-xl font-semibold text-[#2d2943]">
                  <AnimatedNumber value={analytics.completedTasksThisWeek} /> tasks
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Completion quality matters more than volume. Use this as pacing feedback.
                </p>
              </article>
            </div>
          </SectionCard>

          <SectionCard
            title="Subject pressure map"
            subtitle="Time spent against completion rate to show where confidence is building or slipping."
          >
            <div className="grid gap-3">
              {analytics.subjectBreakdown.slice(0, 4).map((subject) => (
                <article key={subject.subject_name} className="cm-list-card">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#2d2943]">{subject.subject_name}</p>
                      <p className="text-xs text-slate-500">
                        {subject.completed_tasks}/{subject.total_tasks} tasks closed
                      </p>
                    </div>
                    <span className="rounded-full bg-[#fff0e4] px-3 py-1 text-xs font-semibold text-[#cf744b]">
                      {Math.round(subject.completion_rate * 100)}%
                    </span>
                  </div>
                  <div className="mt-3 h-2 rounded-full bg-slate-200">
                    <div
                      className="h-2 rounded-full bg-[#e68458]"
                      style={{ width: `${Math.max(6, Math.round(subject.completion_rate * 100))}%` }}
                    />
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{subject.total_minutes} minutes logged</p>
                </article>
              ))}
            </div>
          </SectionCard>
        </div>

        <SectionCard title="Charts" subtitle="Weekly comparison, subject time distribution, and work depth mix.">
          <InsightsAdvancedCharts
            weeklyComparison={analytics.weeklyComparison}
            dailyTrend={analytics.dailyTrend}
            subjectBreakdown={analytics.subjectBreakdown}
            deepLight={analytics.deepLight}
            timeOfDay={analytics.timeOfDay}
          />
        </SectionCard>

        <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
          <SectionCard title="Recommendations" subtitle="Small, practical adjustments for next week.">
            {analytics.recommendations.length === 0 ? (
              <p className="text-sm text-slate-600">No recommendations right now. Your study rhythm looks well balanced.</p>
            ) : (
              <ul className="grid gap-3">
                {analytics.recommendations.map((tip) => (
                  <li key={tip} className="cm-list-card text-sm text-slate-700">
                    {tip}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Weekly Summary" subtitle="A concise reflection of this week.">
            <p className="text-sm leading-relaxed text-slate-700">{analytics.weeklySummary}</p>
          </SectionCard>
        </div>

        <SectionCard title="Badges Earned" subtitle="Your milestone history across planning and focus habits.">
          {badges.length === 0 ? (
            <p className="text-sm text-slate-600">No badges unlocked yet. A few more finished tasks and focus sessions will start filling this shelf.</p>
          ) : (
            <BadgeCollection badges={badges} />
          )}
        </SectionCard>
      </div>
    </AppShell>
  );
}
