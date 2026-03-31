import { getLeaderboardData, getUserDirectoryData } from "@/lib/admin-data";
import { requireAdminPageSession } from "@/lib/admin-auth";

type PageProps = {
  searchParams: Promise<{
    semester?: string;
  }>;
};

export default async function AdminLeaderboardPage({ searchParams }: PageProps) {
  const { semester = "" } = await searchParams;
  const semesterFilter = Number(semester);

  const { supabase } = await requireAdminPageSession();
  const users = await getUserDirectoryData(supabase, {});
  const semesterOptions = [...new Set(users.map((item) => item.semester).filter(Boolean))]
    .map((value) => Number(value))
    .sort((a, b) => a - b);

  const leaderboard = await getLeaderboardData(
    supabase,
    Number.isInteger(semesterFilter) && semesterFilter > 0 ? semesterFilter : undefined,
  );

  return (
    <div className="grid gap-6">
      <header className="cm-page-hero">
        <p className="cm-page-eyebrow">Competitive view</p>
        <h1 className="text-3xl font-semibold text-slate-900">Leaderboard</h1>
        <p className="mt-2 text-sm text-slate-600">
          Rank users by XP, level, and study minutes.
        </p>
      </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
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
            <button
              type="submit"
              className="rounded-full bg-[#0e6f62] px-5 py-2 text-sm font-semibold text-white"
            >
              Apply
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-3 py-2">Rank</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">XP</th>
                  <th className="px-3 py-2">Level</th>
                  <th className="px-3 py-2">Total Minutes</th>
                  <th className="px-3 py-2">Semester</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.length === 0 ? (
                  <tr>
                    <td className="px-3 py-4 text-slate-500" colSpan={6}>
                      No leaderboard rows yet.
                    </td>
                  </tr>
                ) : (
                  leaderboard.map((row) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="px-3 py-2 font-semibold text-[#103c35]">#{row.rank}</td>
                      <td className="px-3 py-2 text-slate-900">{row.name}</td>
                      <td className="px-3 py-2 text-slate-700">{row.xp}</td>
                      <td className="px-3 py-2 text-slate-700">{row.level}</td>
                      <td className="px-3 py-2 text-slate-700">{row.totalMinutes}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {row.semester ? `Semester ${row.semester}` : "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
    </div>
  );
}
