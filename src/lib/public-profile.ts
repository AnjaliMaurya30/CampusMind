import type { SupabaseClient } from "@supabase/supabase-js";

type PublicProfileRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  semester: number | null;
  field_of_study: string | null;
  is_profile_public: boolean;
  show_stats_public: boolean;
  show_badges_public: boolean;
};

type PublicStatsRow = {
  xp: number | null;
  level: number | null;
  total_minutes: number | null;
  current_streak: number | null;
  best_streak: number | null;
};

type BadgeJoinRow = {
  earned_at: string;
  badges:
    | {
        code: string;
        name: string;
        description: string | null;
      }
    | Array<{
        code: string;
        name: string;
        description: string | null;
      }>
    | null;
};

export type PublicProfilePayload = {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  semester: number | null;
  fieldOfStudy: string | null;
  isProfilePublic: boolean;
  showStatsPublic: boolean;
  showBadgesPublic: boolean;
  canShowStats: boolean;
  canShowBadges: boolean;
  stats: null | {
    xp: number;
    level: number;
    totalMinutes: number;
    currentStreak: number;
    bestStreak: number;
    xpIntoLevel: number;
    xpToNextLevel: number;
    progressPercent: number;
  };
  badges: Array<{
    code: string;
    name: string;
    description: string | null;
    earnedAt: string;
  }>;
};

function displayName(row: { full_name: string | null }): string {
  const name = row.full_name?.trim();
  return name && name.length > 0 ? name : "Student";
}

export async function getPublicProfileForViewer(
  supabase: SupabaseClient,
  viewerUserId: string,
  targetUserId: string,
): Promise<PublicProfilePayload | null> {
  const { data, error } = await supabase
    .from("public_profiles")
    .select(
      "id, full_name, avatar_url, semester, field_of_study, is_profile_public, show_stats_public, show_badges_public",
    )
    .eq("id", targetUserId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  const row = (data as PublicProfileRow | null) ?? null;
  if (!row) {
    return null;
  }

  const isSelf = viewerUserId === targetUserId;
  const canShowStats = isSelf || Boolean(row.show_stats_public);
  const canShowBadges = isSelf || Boolean(row.show_badges_public);

  let stats: PublicProfilePayload["stats"] = null;
  if (canShowStats) {
    const statsRes = await supabase
      .from("user_stats")
      .select("xp, level, total_minutes, current_streak, best_streak")
      .eq("user_id", targetUserId)
      .maybeSingle();

    if (statsRes.error) {
      throw new Error(statsRes.error.message);
    }

    const statsRow = (statsRes.data as PublicStatsRow | null) ?? null;
    const xp = Math.max(0, Number(statsRow?.xp ?? 0));
    const level = Math.max(1, Number(statsRow?.level ?? Math.floor(xp / 200) + 1));
    const totalMinutes = Math.max(0, Number(statsRow?.total_minutes ?? 0));
    const currentStreak = Math.max(0, Number(statsRow?.current_streak ?? 0));
    const bestStreak = Math.max(0, Number(statsRow?.best_streak ?? 0));
    const xpIntoLevel = xp % 200;
    const xpToNextLevel = 200 - xpIntoLevel;
    const progressPercent = Math.max(0, Math.min(100, Math.round((xpIntoLevel / 200) * 100)));

    stats = {
      xp,
      level,
      totalMinutes,
      currentStreak,
      bestStreak,
      xpIntoLevel,
      xpToNextLevel,
      progressPercent,
    };
  }

  let badges: PublicProfilePayload["badges"] = [];
  if (canShowBadges) {
    const badgesRes = await supabase
      .from("user_badges")
      .select("earned_at, badges(code, name, description)")
      .eq("user_id", targetUserId)
      .order("earned_at", { ascending: false });

    if (badgesRes.error) {
      throw new Error(badgesRes.error.message);
    }

    badges = ((badgesRes.data ?? []) as BadgeJoinRow[])
      .map((item) => {
        const joined = Array.isArray(item.badges) ? item.badges[0] : item.badges;
        return {
          code: String(joined?.code ?? ""),
          name: String(joined?.name ?? "Badge"),
          description:
            joined?.description == null || String(joined.description).trim() === ""
              ? null
              : String(joined.description),
          earnedAt: item.earned_at,
        };
      })
      .filter((item) => item.code);
  }

  return {
    id: row.id,
    fullName: displayName(row),
    avatarUrl: row.avatar_url,
    semester: row.semester,
    fieldOfStudy: row.field_of_study,
    isProfilePublic: Boolean(row.is_profile_public),
    showStatsPublic: Boolean(row.show_stats_public),
    showBadgesPublic: Boolean(row.show_badges_public),
    canShowStats,
    canShowBadges,
    stats,
    badges,
  };
}
