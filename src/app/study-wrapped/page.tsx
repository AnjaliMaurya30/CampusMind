import { redirect } from "next/navigation";

import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";
import { createServerSupabaseForToken, getServerSessionUser } from "@/lib/supabase/server";
import { getWrappedAnalytics } from "@/lib/wrapped-analytics";

export default async function StudyWrappedPage() {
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

  const wrapped = await getWrappedAnalytics(user.id);

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Semester reflection</p>
          <h1 className="text-3xl font-semibold">Study Wrapped</h1>
          <p className="mt-2 text-sm text-slate-600">
            A share-worthy recap of how your calm academic system actually showed up this semester.
          </p>
        </header>

        <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
          <SectionCard
            title={`${wrapped.student} · ${wrapped.semesterLabel}`}
            subtitle={wrapped.storyBeat}
            className="bg-[linear-gradient(135deg,rgba(255,250,245,0.98),rgba(255,244,236,0.9))]"
          >
            <div className="mb-4 flex flex-wrap gap-2">
              <span className="cm-chip" data-tone="accent">Semester recap</span>
              <span className="cm-chip" data-tone="soft">Built from real study data</span>
            </div>
            <p className="max-w-3xl text-sm leading-7 text-slate-700">{wrapped.narrative}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {wrapped.shareHighlights.map((highlight) => (
                <span
                  key={highlight.label}
                  className="rounded-full border border-[#f0ddd0] bg-white/90 px-4 py-2 text-sm font-semibold text-[#2d2943]"
                >
                  {highlight.label}: <span className="text-[#d97349]">{highlight.value}</span>
                </span>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Share card preview"
            subtitle="A compact story card ready for a screenshot or presentation."
            className="bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(255,247,239,0.92))]"
          >
            <div className="rounded-[30px] border border-[#f0ddd0] bg-[linear-gradient(180deg,#fff9f3,#fff3e7)] p-5 shadow-[0_20px_50px_rgba(223,136,92,0.10)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#d27c53]">
                CampusMind Wrapped
              </p>
              <h2 className="mt-3 text-2xl font-semibold text-[#2d2943]">{wrapped.student}</h2>
              <p className="mt-1 text-sm text-slate-600">{wrapped.semesterLabel}</p>
              <div className="mt-5 grid gap-3">
                {wrapped.shareHighlights.map((highlight) => (
                  <div
                    key={highlight.label}
                    className="flex items-center justify-between rounded-[20px] border border-[#efd8ca] bg-white/85 px-4 py-3"
                  >
                    <span className="text-sm text-slate-600">{highlight.label}</span>
                    <span className="text-sm font-semibold text-[#2d2943]">{highlight.value}</span>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-sm leading-6 text-slate-600">{wrapped.storyBeat}</p>
              <p className="mt-3 text-xs uppercase tracking-[0.18em] text-[#d27c53]">
                Calm progress. Clear story. Share when ready.
              </p>
            </div>
          </SectionCard>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {wrapped.cards.map((card) => (
            <SectionCard key={card.key} title={card.title} className="cm-animate-in">
              <p className="text-2xl font-semibold text-[#d97349]">{card.value}</p>
              <p className="mt-2 text-sm leading-6 text-slate-600">{card.detail}</p>
            </SectionCard>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
          <SectionCard
            title="Narrative summary"
            subtitle="A calmer interpretation of performance than a raw leaderboard snapshot."
          >
            <div className="grid gap-3 text-sm leading-7 text-slate-700">
              <p>{wrapped.narrative}</p>
              <p>
                The wrapped view is built to reinforce your system, not just your outcomes: plan,
                focus, connect, and reflect.
              </p>
            </div>
          </SectionCard>

          <SectionCard title="Badge highlights" subtitle="Milestones that shaped the semester tone.">
            {wrapped.badgeHighlights.length === 0 ? (
              <p className="text-sm text-slate-600">No badge highlights yet. A few more focused sessions will change that.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {wrapped.badgeHighlights.map((badge) => (
                  <article
                    key={badge.code}
                    className="rounded-[22px] border border-[#f0ddd0] bg-white/88 p-4 text-center"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#d27c53]">
                      {badge.code.replaceAll("_", " ")}
                    </p>
                    <p className="mt-3 text-sm font-semibold text-[#2d2943]">{badge.name}</p>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </AppShell>
  );
}

