import type { SupabaseClient } from "@supabase/supabase-js";
import { dbQuery } from "@/lib/db";

type AnySupabase = SupabaseClient;

export type OverviewStats = {
  totalUsers: number;
  totalTasks: number;
  totalStudySessions: number;
  totalStudyMinutes: number;
  avgMinutesPerUser: number;
  activeUsersThisWeek: number;
  newUsersThisMonth: number;
};

export type ActivityUser = {
  userId: string;
  name: string;
  email: string;
  totalMinutes: number;
  xp: number;
};

export type DailySessionsPoint = {
  date: string;
  sessions: number;
};

export type PopularSubject = {
  name: string;
  count: number;
};

export type UserDirectoryRow = {
  id: string;
  name: string;
  email: string;
  semester: number | null;
  fieldOfStudy: string | null;
  role: string;
  xp: number;
  level: number;
  totalMinutes: number;
};

type DirectoryProfileRow = {
  id: string;
  name: string | null;
  email: string | null;
  semester: number | null;
  field_of_study: string | null;
  role: string | null;
};

export type LeaderboardRow = {
  rank: number;
  id: string;
  name: string;
  email: string;
  semester: number | null;
  xp: number;
  level: number;
  totalMinutes: number;
};

export type EngagementPoint = {
  week: string;
  sessions: number;
  minutes: number;
};

export type AnalyticsStats = {
  averageDailyStudyTime: number;
  averageTasksPerUser: number;
  deepSessions: number;
  lightSessions: number;
  deepLightRatio: string;
  engagementGrowth: EngagementPoint[];
};

export type PeerMonitoringStats = {
  totalPeerRequests: number;
  totalActiveMatches: number;
  peerSessionsScheduled: number;
  mostMatchedSemester: string;
};

export type BadgeDistributionRow = {
  badgeId: string;
  badgeName: string;
  earnedCount: number;
  completionRatePercent: number;
};

type ProfileLite = {
  id: string;
  name: string | null;
  email: string | null;
  semester: number | null;
  field_of_study: string | null;
  role: string;
  created_at: string;
  onboarding_completed: boolean;
};

type UserStatsLite = {
  user_id: string;
  xp: number;
  level: number;
  total_minutes: number;
  best_streak: number;
};

function getStartOfWeekIso(now = new Date()): string {
  const copy = new Date(now);
  const day = copy.getUTCDay();
  const diff = day === 0 ? 6 : day - 1;
  copy.setUTCDate(copy.getUTCDate() - diff);
  copy.setUTCHours(0, 0, 0, 0);
  return copy.toISOString();
}

function getStartOfMonthIso(now = new Date()): string {
  const copy = new Date(now);
  copy.setUTCDate(1);
  copy.setUTCHours(0, 0, 0, 0);
  return copy.toISOString();
}

function toDateKey(iso: string): string {
  return iso.slice(0, 10);
}

async function countRows(supabase: AnySupabase, table: string): Promise<number> {
  const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true });
  if (error) {
    return 0;
  }
  return count ?? 0;
}

export async function getOverviewStats(supabase: AnySupabase): Promise<OverviewStats> {
  const [totalUsers, totalTasks, totalStudySessions, sessionsRows, activeWeekRows, newUsersRows] =
    await Promise.all([
      countRows(supabase, "profiles"),
      countRows(supabase, "tasks"),
      countRows(supabase, "study_sessions"),
      supabase.from("study_sessions").select("duration_minutes"),
      supabase
        .from("study_sessions")
        .select("user_id, created_at")
        .gte("created_at", getStartOfWeekIso()),
      supabase.from("profiles").select("id, created_at").gte("created_at", getStartOfMonthIso()),
    ]);

  const totalStudyMinutes =
    sessionsRows.data?.reduce((sum, row) => sum + Number(row.duration_minutes ?? 0), 0) ?? 0;
  const avgMinutesPerUser = totalUsers > 0 ? Math.round(totalStudyMinutes / totalUsers) : 0;

  const activeUsersThisWeek = new Set((activeWeekRows.data ?? []).map((row) => row.user_id)).size;
  const newUsersThisMonth = (newUsersRows.data ?? []).length;

  return {
    totalUsers,
    totalTasks,
    totalStudySessions,
    totalStudyMinutes,
    avgMinutesPerUser,
    activeUsersThisWeek,
    newUsersThisMonth,
  };
}

export async function getActivityMonitoringData(supabase: AnySupabase): Promise<{
  topActiveUsers: ActivityUser[];
  leastActiveUsers: ActivityUser[];
  sessionsPerDay: DailySessionsPoint[];
  popularSubjects: PopularSubject[];
}> {
  const [statsRes, profilesRes, sessionsRes, subjectsRes] = await Promise.all([
    supabase
      .from("user_stats")
      .select("user_id, total_minutes, xp")
      .order("total_minutes", { ascending: false })
      .limit(200),
    supabase.from("profiles").select("id, name, email"),
    supabase
      .from("study_sessions")
      .select("created_at")
      .gte("created_at", new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString()),
    supabase.from("subjects").select("name"),
  ]);

  const profileMap = new Map(
    (profilesRes.data ?? []).map((profile) => [
      profile.id,
      {
        name: profile.name ?? "Student",
        email: profile.email ?? "",
      },
    ]),
  );

  const statRows = statsRes.data ?? [];
  const toRow = (row: { user_id: string; total_minutes: number; xp: number }): ActivityUser => ({
    userId: row.user_id,
    name: profileMap.get(row.user_id)?.name ?? "Student",
    email: profileMap.get(row.user_id)?.email ?? "",
    totalMinutes: Number(row.total_minutes ?? 0),
    xp: Number(row.xp ?? 0),
  });

  const topActiveUsers = statRows.slice(0, 10).map(toRow);
  const leastActiveUsers = [...statRows]
    .sort((a, b) => Number(a.total_minutes ?? 0) - Number(b.total_minutes ?? 0))
    .slice(0, 10)
    .map(toRow);

  const sessionsByDate = new Map<string, number>();
  for (const row of sessionsRes.data ?? []) {
    const key = toDateKey(String(row.created_at));
    sessionsByDate.set(key, (sessionsByDate.get(key) ?? 0) + 1);
  }
  const sessionsPerDay = [...sessionsByDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, sessions]) => ({ date, sessions }));

  const subjectCount = new Map<string, number>();
  for (const row of subjectsRes.data ?? []) {
    const name = String(row.name ?? "").trim();
    if (!name) continue;
    subjectCount.set(name, (subjectCount.get(name) ?? 0) + 1);
  }
  const popularSubjects = [...subjectCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

  return { topActiveUsers, leastActiveUsers, sessionsPerDay, popularSubjects };
}

export async function getUserDirectoryData(
  supabase: AnySupabase,
  options: { query?: string; semester?: number },
): Promise<UserDirectoryRow[]> {
  const [profilesRes, statsRes] = await Promise.all([
    supabase.from("profiles").select("id, name, email, semester, field_of_study, role"),
    supabase.from("user_stats").select("user_id, xp, level, total_minutes, best_streak"),
  ]);

  const normalizedQuery = (options.query ?? "").trim().toLowerCase();
  const statsMap = new Map(
    (statsRes.data ?? []).map((row) => [row.user_id, row as UserStatsLite]),
  );

  // Primary path: rely on RLS-protected Supabase query.
  if (!profilesRes.error && !statsRes.error) {
    return (profilesRes.data ?? [])
      .map((row) => {
        const stats = statsMap.get(row.id);
        const email = row.email ?? "";
        const fallbackName = email.includes("@") ? email.split("@")[0] : "Student";
        return {
          id: row.id,
          name: row.name?.trim() || fallbackName,
          email,
          semester: row.semester,
          fieldOfStudy: row.field_of_study,
          role: row.role ?? "student",
          xp: Number(stats?.xp ?? 0),
          level: Number(stats?.level ?? 1),
          totalMinutes: Number(stats?.total_minutes ?? 0),
        };
      })
      .filter((row) => {
        if (options.semester && row.semester !== options.semester) {
          return false;
        }

        if (!normalizedQuery) {
          return true;
        }

        return (
          row.name.toLowerCase().includes(normalizedQuery) ||
          row.email.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  // Fallback for schema/policy drift in local setups.
  const [profileRows, statsRows] = await Promise.all([
    dbQuery<DirectoryProfileRow>(
      `
        SELECT
          id::text AS id,
          NULL::text AS name,
          email,
          semester,
          field_of_study,
          role
        FROM profiles
      `,
    ),
    dbQuery<UserStatsLite>(
      `
        SELECT
          user_id::text AS user_id,
          xp,
          level,
          total_minutes,
          best_streak
        FROM user_stats
      `,
    ),
  ]);

  const fallbackStatsMap = new Map(
    profileRows.rows.length === 0 && (statsRes.data ?? []).length > 0
      ? (statsRes.data ?? []).map((row) => [row.user_id, row as UserStatsLite])
      : statsRows.rows.map((row) => [row.user_id, row]),
  );

  return profileRows.rows
    .map((row) => {
      const stats = fallbackStatsMap.get(row.id);
      const email = row.email ?? "";
      const fallbackName = email.includes("@") ? email.split("@")[0] : "Student";

      return {
        id: row.id,
        name: fallbackName,
        email,
        semester: row.semester,
        fieldOfStudy: row.field_of_study,
        role: row.role ?? "student",
        xp: Number(stats?.xp ?? 0),
        level: Number(stats?.level ?? 1),
        totalMinutes: Number(stats?.total_minutes ?? 0),
      };
    })
    .filter((row) => {
      if (options.semester && row.semester !== options.semester) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      return (
        row.name.toLowerCase().includes(normalizedQuery) ||
        row.email.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getLeaderboardData(
  supabase: AnySupabase,
  semester?: number,
): Promise<LeaderboardRow[]> {
  const [profilesRes, statsRes] = await Promise.all([
    supabase.from("profiles").select("id, name, email, semester"),
    supabase.from("user_stats").select("user_id, xp, level, total_minutes"),
  ]);

  const profileMap = new Map(
    (profilesRes.data ?? []).map((profile) => [profile.id, profile as ProfileLite]),
  );

  const rows = (statsRes.data ?? [])
    .map((stats) => {
      const profile = profileMap.get(stats.user_id);
      if (!profile) {
        return null;
      }

      return {
        id: profile.id,
        name: profile.name ?? "Student",
        email: profile.email ?? "",
        semester: profile.semester,
        xp: Number(stats.xp ?? 0),
        level: Number(stats.level ?? 1),
        totalMinutes: Number(stats.total_minutes ?? 0),
      };
    })
    .filter((row): row is Omit<LeaderboardRow, "rank"> => {
      if (!row) {
        return false;
      }
      if (semester && row.semester !== semester) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.xp !== a.xp) return b.xp - a.xp;
      return b.totalMinutes - a.totalMinutes;
    });

  return rows.map((row, index) => ({
    rank: index + 1,
    ...row,
  }));
}

export async function getAnalyticsStats(supabase: AnySupabase): Promise<AnalyticsStats> {
  const [sessionsRes, tasksCount, usersCount] = await Promise.all([
    supabase
      .from("study_sessions")
      .select("duration_minutes, difficulty, created_at")
      .order("created_at", { ascending: true }),
    countRows(supabase, "tasks"),
    countRows(supabase, "profiles"),
  ]);

  const sessions = sessionsRes.data ?? [];
  const totalMinutes = sessions.reduce((sum, row) => sum + Number(row.duration_minutes ?? 0), 0);

  const daysWithData = new Set(sessions.map((row) => toDateKey(String(row.created_at)))).size;
  const averageDailyStudyTime =
    daysWithData > 0 ? Math.round(totalMinutes / daysWithData) : 0;
  const averageTasksPerUser = usersCount > 0 ? Number((tasksCount / usersCount).toFixed(2)) : 0;

  let deepSessions = 0;
  let lightSessions = 0;
  for (const session of sessions) {
    const duration = Number(session.duration_minutes ?? 0);
    const difficulty = String(session.difficulty ?? "").toLowerCase();
    if (duration >= 50 || difficulty === "hard") {
      deepSessions += 1;
    } else {
      lightSessions += 1;
    }
  }

  const deepLightRatio =
    lightSessions === 0 ? `${deepSessions}:0` : `${deepSessions}:${lightSessions}`;

  const fourWeeksAgo = new Date();
  fourWeeksAgo.setUTCDate(fourWeeksAgo.getUTCDate() - 27);
  fourWeeksAgo.setUTCHours(0, 0, 0, 0);

  const engagementMap = new Map<string, { sessions: number; minutes: number }>();
  for (const session of sessions) {
    const createdAt = new Date(String(session.created_at));
    if (createdAt < fourWeeksAgo) {
      continue;
    }
    const monday = new Date(createdAt);
    const day = monday.getUTCDay();
    const diff = day === 0 ? 6 : day - 1;
    monday.setUTCDate(monday.getUTCDate() - diff);
    monday.setUTCHours(0, 0, 0, 0);
    const key = monday.toISOString().slice(0, 10);
    const current = engagementMap.get(key) ?? { sessions: 0, minutes: 0 };
    current.sessions += 1;
    current.minutes += Number(session.duration_minutes ?? 0);
    engagementMap.set(key, current);
  }

  const engagementGrowth = [...engagementMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-4)
    .map(([week, values]) => ({
      week,
      sessions: values.sessions,
      minutes: values.minutes,
    }));

  return {
    averageDailyStudyTime,
    averageTasksPerUser,
    deepSessions,
    lightSessions,
    deepLightRatio,
    engagementGrowth,
  };
}

export async function getPeerMonitoringStats(
  supabase: AnySupabase,
): Promise<PeerMonitoringStats> {
  const [requestsCount, activeMatchesCount, scheduledMatchesCount, matchesRes, profilesRes] =
    await Promise.all([
      countRows(supabase, "peer_requests"),
      supabase
        .from("peer_matches")
        .select("id", { count: "exact", head: true })
        .eq("status", "active"),
      supabase
        .from("peer_matches")
        .select("id", { count: "exact", head: true })
        .eq("status", "scheduled"),
      supabase.from("peer_matches").select("matched_user_id"),
      supabase.from("profiles").select("id, semester"),
    ]);

  const semesterMap = new Map(
    (profilesRes.data ?? []).map((profile) => [profile.id, profile.semester]),
  );
  const frequency = new Map<string, number>();

  for (const match of matchesRes.data ?? []) {
    const semester = semesterMap.get(match.matched_user_id);
    const key = semester == null ? "Unknown" : String(semester);
    frequency.set(key, (frequency.get(key) ?? 0) + 1);
  }

  const mostMatchedSemester =
    [...frequency.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "N/A";

  return {
    totalPeerRequests: requestsCount,
    totalActiveMatches: activeMatchesCount.count ?? 0,
    peerSessionsScheduled: scheduledMatchesCount.count ?? 0,
    mostMatchedSemester,
  };
}

export async function getBadgeDistribution(
  supabase: AnySupabase,
): Promise<BadgeDistributionRow[]> {
  const [badgesRes, userBadgesRes, usersCount] = await Promise.all([
    supabase.from("badges").select("id, name"),
    supabase.from("user_badges").select("badge_id, user_id"),
    countRows(supabase, "profiles"),
  ]);

  const badgeMap = new Map(
    (badgesRes.data ?? []).map((badge) => [badge.id, badge.name ?? "Badge"]),
  );

  const badgeEarners = new Map<string, Set<string>>();
  for (const entry of userBadgesRes.data ?? []) {
    const current = badgeEarners.get(entry.badge_id) ?? new Set<string>();
    current.add(entry.user_id);
    badgeEarners.set(entry.badge_id, current);
  }

  return [...badgeEarners.entries()]
    .map(([badgeId, earners]) => ({
      badgeId,
      badgeName: badgeMap.get(badgeId) ?? "Badge",
      earnedCount: earners.size,
      completionRatePercent:
        usersCount > 0 ? Number(((earners.size / usersCount) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.earnedCount - a.earnedCount);
}

export async function getUserStatsForExport(supabase: AnySupabase): Promise<
  Array<{
    id: string;
    name: string;
    email: string;
    semester: number | null;
    fieldOfStudy: string | null;
    role: string;
    onboardingCompleted: boolean;
    xp: number;
    level: number;
    totalMinutes: number;
    bestStreak: number;
  }>
> {
  const [profilesRes, statsRes] = await Promise.all([
    supabase.from("profiles").select(
      "id, name, email, semester, field_of_study, role, onboarding_completed",
    ),
    supabase.from("user_stats").select("user_id, xp, level, total_minutes, best_streak"),
  ]);

  const statsMap = new Map((statsRes.data ?? []).map((row) => [row.user_id, row]));

  return (profilesRes.data ?? []).map((profile) => {
    const stats = statsMap.get(profile.id);
    return {
      id: profile.id,
      name: profile.name ?? "Student",
      email: profile.email ?? "",
      semester: profile.semester,
      fieldOfStudy: profile.field_of_study,
      role: profile.role ?? "student",
      onboardingCompleted: Boolean(profile.onboarding_completed),
      xp: Number(stats?.xp ?? 0),
      level: Number(stats?.level ?? 1),
      totalMinutes: Number(stats?.total_minutes ?? 0),
      bestStreak: Number(stats?.best_streak ?? 0),
    };
  });
}

export async function getSessionExportRows(supabase: AnySupabase): Promise<
  Array<{
    id: string;
    userId: string;
    userName: string;
    userEmail: string;
    durationMinutes: number;
    difficulty: string;
    createdAt: string;
  }>
> {
  const [sessionsRes, profilesRes] = await Promise.all([
    supabase
      .from("study_sessions")
      .select("id, user_id, duration_minutes, difficulty, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, name, email"),
  ]);

  const profileMap = new Map(
    (profilesRes.data ?? []).map((profile) => [
      profile.id,
      { name: profile.name ?? "Student", email: profile.email ?? "" },
    ]),
  );

  return (sessionsRes.data ?? []).map((session) => ({
    id: session.id,
    userId: session.user_id,
    userName: profileMap.get(session.user_id)?.name ?? "Student",
    userEmail: profileMap.get(session.user_id)?.email ?? "",
    durationMinutes: Number(session.duration_minutes ?? 0),
    difficulty: String(session.difficulty ?? ""),
    createdAt: String(session.created_at),
  }));
}
