import { redirect } from "next/navigation";

import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";
import { dbQuery } from "@/lib/db";
import { getLeaderboardRows } from "@/lib/gamification";
import { createServerSupabaseForToken, getServerSessionUser } from "@/lib/supabase/server";

type PageProps = {
  searchParams: Promise<{
    semester?: string;
    timeframe?: string;
  }>;
};

export default async function LeaderboardPage({ searchParams }: PageProps) {
  const { semester = "", timeframe = "all" } = await searchParams;
  const semesterFilter = Number(semester);
  const mode = timeframe === "weekly" ? "weekly" : "all";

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
    redirect("/admin/leaderboard");
  }

  if (!onboardingCompleted) {
    redirect("/onboarding");
  }

  const [rows, optionsRes] = await Promise.all([
    getLeaderboardRows({
      semester:
        Number.isInteger(semesterFilter) && semesterFilter > 0 ? semesterFilter : undefined,
      limit: 50,
      mode,
    }),
    dbQuery<{ semester: number }>(
      `
        SELECT DISTINCT semester
        FROM profiles
        WHERE COALESCE(role, 'student') = 'student'
          AND semester IS NOT NULL
        ORDER BY semester ASC
      `,
    ),
  ]);

  const semesterOptions = optionsRes.rows.map((row) => Number(row.semester)).filter(Boolean);
  const currentUserRow = rows.find((row) => row.id === user.id) ?? null;
  const topThree = rows.slice(0, 3);

  return (
    <AppShell>
      <div className="grid gap-6">
        <header className="cm-page-hero">
          <p className="cm-page-eyebrow">Progress ranking</p>
          <h1 className="text-3xl font-semibold text-slate-900">Leaderboard</h1>
          <p className="mt-2 text-sm text-slate-600">
            Friendly ranking based on steady effort, not pressure. Use it as a progress mirror.
          </p>
        </header>

        <SectionCard title="Filters">
          <form className="flex flex-wrap items-center gap-3">
            <select
              name="semester"
              defaultValue={semester}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All semesters</option>
              {semesterOptions.map((value) => (
                <option key={value} value={value}>
                  Semester {value}
                </option>
              ))}
            </select>
            <select
              name="timeframe"
              defaultValue={mode}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="all">All time</option>
              <option value="weekly">This week</option>
            </select>
            <button
              type="submit"
              className="rounded-full bg-[#0e6f62] px-5 py-2 text-sm font-semibold text-white"
            >
              Apply
            </button>
          </form>
        </SectionCard>

        {topThree.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-3">
            {topThree.map((row, index) => (
              <SectionCard
                key={row.id}
                title={index === 0 ? "Top performer" : index === 1 ? "Strong momentum" : "Steady climber"}
                subtitle={`Rank #${row.rank}`}
                className={index === 0 ? "bg-[linear-gradient(180deg,rgba(255,249,243,0.98),rgba(255,241,233,0.92))]" : ""}
              >
                <span className="cm-chip" data-tone={index === 0 ? "accent" : "soft"}>
                  {index === 0 ? "Highest momentum" : index === 1 ? "Close behind" : "Consistent climb"}
                </span>
                <p className="text-xl font-semibold text-[#2d2943]">{row.name}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {row.semester ? `Semester ${row.semester}` : "Semester not set"}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-[18px] bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">XP</p>
                    <p className="mt-1 font-semibold text-[#d97249]">{row.xp}</p>
                  </div>
                  <div className="rounded-[18px] bg-white/80 p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">
                      {mode === "weekly" ? "Weekly score" : "Minutes"}
                    </p>
                    <p className="mt-1 font-semibold text-[#d97249]">
                      {mode === "weekly" ? row.weeklyScore : row.totalMinutes}
                    </p>
                  </div>
                </div>
              </SectionCard>
            ))}
          </div>
        ) : null}

        {currentUserRow ? (
          <SectionCard title="Your standing" subtitle="A calm checkpoint, not a stress signal.">
            <div className="flex flex-wrap items-center gap-4">
              <div className="rounded-[20px] border border-[#f0ddd0] bg-white/85 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Rank</p>
                <p className="mt-1 text-2xl font-semibold text-[#2d2943]">#{currentUserRow.rank}</p>
              </div>
              <div className="rounded-[20px] border border-[#f0ddd0] bg-white/85 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Level</p>
                <p className="mt-1 text-2xl font-semibold text-[#2d2943]">{currentUserRow.level}</p>
              </div>
              <div className="rounded-[20px] border border-[#f0ddd0] bg-white/85 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">
                  {mode === "weekly" ? "Weekly score" : "XP"}
                </p>
                <p className="mt-1 text-2xl font-semibold text-[#2d2943]">
                  {mode === "weekly" ? currentUserRow.weeklyScore : currentUserRow.xp}
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-7 text-slate-600">
              {currentUserRow.rank <= 3
                ? "You are setting the pace right now. Keep the routine calm and repeatable."
                : `You are within striking distance of the next tier. A few focused sessions can move you up from #${currentUserRow.rank}.`}
            </p>
          </SectionCard>
        ) : null}

        <SectionCard title={mode === "weekly" ? "Weekly standings" : "Top 50 Students"}>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-3 py-2">Rank</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Semester</th>
                  <th className="px-3 py-2">XP</th>
                  <th className="px-3 py-2">Level</th>
                  <th className="px-3 py-2">Total Minutes</th>
                  {mode === "weekly" ? <th className="px-3 py-2">Weekly Score</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td className="px-3 py-4 text-slate-500" colSpan={mode === "weekly" ? 7 : 6}>
                      No leaderboard data yet. Finish a few sessions and tasks to populate the standings.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className={`border-b border-slate-100 ${row.id === user.id ? "bg-[#fff6ef]" : ""}`}
                    >
                      <td className="px-3 py-2 font-semibold text-[#103c35]">#{row.rank}</td>
                      <td className="px-3 py-2 text-slate-900">{row.name}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {row.semester ? `Semester ${row.semester}` : "-"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{row.xp}</td>
                      <td className="px-3 py-2 text-slate-700">{row.level}</td>
                      <td className="px-3 py-2 text-slate-700">{row.totalMinutes}</td>
                      {mode === "weekly" ? (
                        <td className="px-3 py-2 text-slate-700">{row.weeklyScore}</td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </AppShell>
  );
}
