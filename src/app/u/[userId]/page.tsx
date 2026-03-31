import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/AppShell";
import { BadgeCollection } from "@/components/BadgeCollection";
import { SectionCard } from "@/components/SectionCard";
import { getPublicProfileForViewer } from "@/lib/public-profile";
import { createServerSupabaseForToken, getServerSessionUser } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{
    userId: string;
  }>;
};

export default async function PublicProfilePage({ params }: PageProps) {
  const { userId } = await params;
  const targetUserId = userId?.trim();

  if (!targetUserId) {
    redirect("/dashboard");
  }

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

  const profile = await getPublicProfileForViewer(supabase, user.id, targetUserId);
  if (!profile) {
    return (
      <AppShell>
        <SectionCard title="Profile is private" subtitle="This student has hidden their profile.">
          <div className="flex flex-wrap gap-2">
            <Link
              href="/leaderboard"
              className="rounded-full bg-[#103c35] px-4 py-2 text-sm font-semibold text-white"
            >
              Back to Leaderboard
            </Link>
            <Link
              href="/peer-exchange"
              className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Back to Peer Exchange
            </Link>
          </div>
        </SectionCard>
      </AppShell>
    );
  }

  const avatarFallback = profile.fullName.charAt(0).toUpperCase() || "S";

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Student profile</p>
          <div className="flex items-center gap-4">
            {profile.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatarUrl}
                alt={`${profile.fullName} avatar`}
                className="h-16 w-16 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="grid h-16 w-16 place-items-center rounded-full bg-[#e6f4f0] text-xl font-semibold text-[#103c35]">
                {avatarFallback}
              </div>
            )}
            <div>
              <h1 className="text-3xl font-semibold text-slate-900">{profile.fullName}</h1>
              <p className="mt-1 text-sm text-slate-600">
                {profile.fieldOfStudy ?? "Field not set"} |{" "}
                {profile.semester ? `Semester ${profile.semester}` : "Semester not set"}
              </p>
            </div>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          <SectionCard title="XP and Level">
            {profile.canShowStats && profile.stats ? (
              <>
                <p className="text-3xl font-semibold text-[#0e6f62]">Lv {profile.stats.level}</p>
                <p className="mt-1 text-sm text-slate-700">{profile.stats.xp} XP total</p>
                <div className="mt-2 h-2 rounded-full bg-slate-200">
                  <div
                    className="h-2 rounded-full bg-[#0e6f62]"
                    style={{ width: `${profile.stats.progressPercent}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {profile.stats.xpToNextLevel} XP to next level
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-600">Stats are private.</p>
            )}
          </SectionCard>

          <SectionCard title="Study Stats">
            {profile.canShowStats && profile.stats ? (
              <div className="grid gap-1 text-sm text-slate-700">
                <p>Total minutes: {profile.stats.totalMinutes}</p>
                <p>Current streak: {profile.stats.currentStreak} days</p>
                <p>Best streak: {profile.stats.bestStreak} days</p>
              </div>
            ) : (
              <p className="text-sm text-slate-600">Stats are private.</p>
            )}
          </SectionCard>
        </div>

        <SectionCard title="Badges">
          {!profile.canShowBadges ? (
            <p className="text-sm text-slate-600">Badges are private.</p>
          ) : profile.badges.length === 0 ? (
            <p className="text-sm text-slate-600">No badges earned yet.</p>
          ) : (
            <BadgeCollection badges={profile.badges} />
          )}
        </SectionCard>

        {user.id === profile.id ? (
          <SectionCard title="Edit profile">
            <Link
              href="/profile"
              className="inline-flex rounded-full bg-[#103c35] px-4 py-2 text-sm font-semibold text-white"
            >
              Go to profile settings
            </Link>
          </SectionCard>
        ) : null}
      </div>
    </AppShell>
  );
}
