import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { AppShell } from "@/components/AppShell";
import { BadgeCollection } from "@/components/BadgeCollection";
import { SectionCard } from "@/components/SectionCard";
import { getNextMilestone } from "@/lib/gamification";
import { getPublicProfileForViewer } from "@/lib/public-profile";
import { createServerSupabaseForToken, getServerSessionUser } from "@/lib/supabase/server";

async function updateProfileSettingsAction(formData: FormData) {
  "use server";

  const { user, accessToken } = await getServerSessionUser();
  if (!user || !accessToken) {
    redirect("/auth/signin");
  }

  const supabase = createServerSupabaseForToken(accessToken);

  const fullName = String(formData.get("full_name") ?? "").trim();
  const avatarUrlRaw = String(formData.get("avatar_url") ?? "").trim();
  const isProfilePublic = formData.get("is_profile_public") === "on";
  const showStatsPublic = formData.get("show_stats_public") === "on";
  const showBadgesPublic = formData.get("show_badges_public") === "on";

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName || "Student",
      avatar_url: avatarUrlRaw || null,
      is_profile_public: isProfilePublic,
      show_stats_public: showStatsPublic,
      show_badges_public: showBadgesPublic,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/profile");
  revalidatePath(`/u/${user.id}`);
}

export default async function ProfilePage() {
  const { user, accessToken } = await getServerSessionUser();
  if (!user || !accessToken) {
    redirect("/auth/signin");
  }

  const supabase = createServerSupabaseForToken(accessToken);
  const { data: viewerProfile, error: viewerError } = await supabase
    .from("profiles")
    .select("role, onboarding_completed")
    .eq("id", user.id)
    .single();

  if (viewerError || !viewerProfile) {
    redirect("/auth/signin");
  }

  if (viewerProfile.role === "admin") {
    redirect("/admin");
  }

  if (!viewerProfile.onboarding_completed) {
    redirect("/onboarding");
  }

  const profile = await getPublicProfileForViewer(supabase, user.id, user.id);
  if (!profile) {
    throw new Error("Could not load profile.");
  }

  const [settingsRes, subjectsRes, sessionsRes, nextMilestone] = await Promise.all([
    supabase
      .from("profiles")
      .select("preferred_study_time, daily_study_hours, study_style")
      .eq("id", user.id)
      .single(),
    supabase.from("subjects").select("id, name").eq("user_id", user.id),
    supabase.from("study_sessions").select("subject_id, duration_minutes").eq("user_id", user.id),
    getNextMilestone(user.id),
  ]);

  const preferredStudyTime = String(settingsRes.data?.preferred_study_time ?? "").trim();
  const dailyStudyHours = Number(settingsRes.data?.daily_study_hours ?? 0);
  const studyStyle = String(settingsRes.data?.study_style ?? "").trim();
  const subjectsById = new Map(
    (subjectsRes.data ?? []).map((subject) => [String(subject.id), String(subject.name)]),
  );
  const topSubjects = Object.entries(
    (sessionsRes.data ?? []).reduce<Record<string, number>>((acc, session) => {
      const subjectId = session.subject_id ? String(session.subject_id) : "__general__";
      acc[subjectId] = (acc[subjectId] ?? 0) + Number(session.duration_minutes ?? 0);
      return acc;
    }, {}),
  )
    .map(([subjectId, minutes]) => ({
      name: subjectId === "__general__" ? "General" : subjectsById.get(subjectId) ?? "General",
      minutes,
    }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 3);

  const avatarFallback = profile.fullName.charAt(0).toUpperCase() || "S";

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Your profile</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-900">{profile.fullName}</h1>
          <p className="mt-2 text-sm text-slate-600">
            {profile.fieldOfStudy ?? "Field not set"} |{" "}
            {profile.semester ? `Semester ${profile.semester}` : "Semester not set"}
          </p>
          <Link
            href={`/u/${user.id}`}
            className="mt-4 inline-flex rounded-full bg-[#103c35] px-4 py-2 text-sm font-semibold text-white"
          >
            View my public profile
          </Link>
        </header>

        <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
          <SectionCard title="Profile identity" subtitle="The study identity other pages now build on.">
            <div className="flex items-center gap-3">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={`${profile.fullName} avatar`}
                  className="h-14 w-14 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div className="grid h-14 w-14 place-items-center rounded-full bg-[#e6f4f0] text-lg font-semibold text-[#103c35]">
                  {avatarFallback}
                </div>
              )}
              <div>
                <p className="font-semibold text-slate-900">{profile.fullName}</p>
                <p className="text-xs text-slate-500">
                  {profile.fieldOfStudy ?? "Field not set"} |{" "}
                  {profile.semester ? `Semester ${profile.semester}` : "Semester not set"}
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-[22px] border border-[#f0ddd0] bg-white/80 p-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">Study rhythm</p>
                <p className="mt-2 text-sm font-semibold text-[#2d2943] capitalize">
                  {preferredStudyTime || "Not set"} focus
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {dailyStudyHours > 0 ? `${dailyStudyHours} hours/day target` : "Daily target not set"}
                </p>
              </div>
              <div className="rounded-[22px] border border-[#f0ddd0] bg-white/80 p-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">Study style</p>
                <p className="mt-2 text-sm font-semibold text-[#2d2943] capitalize">
                  {studyStyle || "Not set yet"}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Public profile is {profile.isProfilePublic ? "visible" : "private"} right now.
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Progress summary" subtitle="Your current compounding loop.">
            {profile.stats ? (
              <div className="grid gap-4">
                <div>
                  <p className="text-3xl font-semibold text-[#0e6f62]">
                    Lv <AnimatedNumber value={profile.stats.level} />
                  </p>
                  <p className="mt-1 text-sm text-slate-700">{profile.stats.xp} XP total</p>
                </div>
                <div className="mt-2 h-2 rounded-full bg-slate-200">
                  <div
                    className="h-2 rounded-full bg-[#0e6f62]"
                    style={{ width: `${profile.stats.progressPercent}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {profile.stats.xpToNextLevel} XP to next level
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[20px] border border-[#f0ddd0] bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Minutes</p>
                    <p className="mt-2 text-lg font-semibold text-[#2d2943]">
                      <AnimatedNumber value={profile.stats.totalMinutes} />
                    </p>
                  </div>
                  <div className="rounded-[20px] border border-[#f0ddd0] bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Current streak</p>
                    <p className="mt-2 text-lg font-semibold text-[#2d2943]">
                      <AnimatedNumber value={profile.stats.currentStreak} />d
                    </p>
                  </div>
                  <div className="rounded-[20px] border border-[#f0ddd0] bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Best streak</p>
                    <p className="mt-2 text-lg font-semibold text-[#2d2943]">
                      <AnimatedNumber value={profile.stats.bestStreak} />d
                    </p>
                  </div>
                </div>
                {nextMilestone ? (
                  <div className="rounded-[22px] border border-[#f0ddd0] bg-white/80 p-4">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">Next milestone</p>
                    <p className="mt-2 text-sm font-semibold text-[#2d2943]">{nextMilestone.title}</p>
                    <p className="mt-1 text-sm text-slate-600">{nextMilestone.description}</p>
                    <div className="mt-3 h-2 rounded-full bg-slate-200">
                      <div
                        className="h-2 rounded-full bg-[#e68458]"
                        style={{ width: `${nextMilestone.progressPercent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      {nextMilestone.current}/{nextMilestone.target} complete
                    </p>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-slate-600">Stats unavailable.</p>
            )}
          </SectionCard>
        </div>

        <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
          <SectionCard title="Public profile preview" subtitle="What peers can understand about you at a glance.">
            <div className="rounded-[26px] border border-[#f0ddd0] bg-[linear-gradient(180deg,#fffaf6,#fff4eb)] p-5">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#d27c53]">Visible to peers</p>
              <h2 className="mt-3 text-2xl font-semibold text-[#2d2943]">{profile.fullName}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {profile.fieldOfStudy ?? "Field not set"} ·{" "}
                {profile.semester ? `Semester ${profile.semester}` : "Semester not set"}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#2d2943]">
                  {profile.isProfilePublic ? "Public profile on" : "Profile hidden"}
                </span>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#2d2943]">
                  {profile.showStatsPublic ? "Stats visible" : "Stats hidden"}
                </span>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#2d2943]">
                  {profile.showBadgesPublic ? "Badges visible" : "Badges hidden"}
                </span>
              </div>
              <Link
                href={`/u/${user.id}`}
                className="mt-5 inline-flex rounded-full bg-[#103c35] px-4 py-2 text-sm font-semibold text-white"
              >
                Preview public page
              </Link>
            </div>
          </SectionCard>

          <SectionCard title="Top subjects" subtitle="Where your focus has landed most often recently.">
            {topSubjects.length === 0 ? (
              <p className="text-sm text-slate-600">Log a few study sessions to build subject trends.</p>
            ) : (
              <div className="grid gap-3">
                {topSubjects.map((subject, index) => (
                  <article
                    key={subject.name}
                    className="flex items-center justify-between rounded-[22px] border border-[#f0ddd0] bg-white/80 p-4"
                  >
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.2em] text-[#d27c53]">
                        #{index + 1} focus area
                      </p>
                      <p className="mt-2 text-sm font-semibold text-[#2d2943]">{subject.name}</p>
                    </div>
                    <span className="rounded-full bg-[#fff0e4] px-3 py-1 text-sm font-semibold text-[#cf744b]">
                      {subject.minutes} min
                    </span>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <SectionCard title="Privacy Settings" subtitle="Control what other students can view on your public profile.">
          <form action={updateProfileSettingsAction} className="grid gap-4">
            <div className="grid gap-2">
              <label htmlFor="full_name" className="text-sm font-medium text-slate-700">
                Display name
              </label>
              <input
                id="full_name"
                name="full_name"
                defaultValue={profile.fullName}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-2">
              <label htmlFor="avatar_url" className="text-sm font-medium text-slate-700">
                Avatar URL (optional)
              </label>
              <input
                id="avatar_url"
                name="avatar_url"
                defaultValue={profile.avatarUrl ?? ""}
                placeholder="https://..."
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                name="is_profile_public"
                defaultChecked={profile.isProfilePublic}
                className="h-4 w-4 rounded border-slate-300"
              />
              Make profile public
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                name="show_stats_public"
                defaultChecked={profile.showStatsPublic}
                className="h-4 w-4 rounded border-slate-300"
              />
              Show stats publicly (XP, level, minutes, streak)
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                name="show_badges_public"
                defaultChecked={profile.showBadgesPublic}
                className="h-4 w-4 rounded border-slate-300"
              />
              Show badges publicly
            </label>

            <div>
              <button
                type="submit"
                className="rounded-full bg-[#103c35] px-5 py-2 text-sm font-semibold text-white"
              >
                Save settings
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Achievements" subtitle="Quiet signals that your system is compounding.">
          <BadgeCollection badges={profile.badges} />
        </SectionCard>
      </div>
    </AppShell>
  );
}
