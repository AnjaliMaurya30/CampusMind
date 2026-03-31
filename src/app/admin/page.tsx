import { AdminDailySessionsChart } from "@/components/admin/AdminDailySessionsChart";
import {
  getActivityMonitoringData,
  getOverviewStats,
} from "@/lib/admin-data";
import { requireAdminPageSession } from "@/lib/admin-auth";

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdminPageSession();
  const [overview, activity] = await Promise.all([
    getOverviewStats(supabase),
    getActivityMonitoringData(supabase),
  ]);

  const cards = [
    { label: "Total Users", value: overview.totalUsers },
    { label: "Total Tasks", value: overview.totalTasks },
    { label: "Total Study Sessions", value: overview.totalStudySessions },
    { label: "Total Study Minutes", value: overview.totalStudyMinutes },
    { label: "Avg Minutes/User", value: overview.avgMinutesPerUser },
  ];

  return (
    <div className="grid gap-6">
      <header className="cm-page-hero">
        <p className="cm-page-eyebrow">System overview</p>
        <h1 className="text-3xl font-semibold text-slate-900">Admin Overview</h1>
        <p className="mt-2 text-sm text-slate-600">
          System overview stats, user activity, and monitoring insights.
        </p>
      </header>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {cards.map((card) => (
            <article key={card.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">{card.label}</p>
              <p className="mt-2 text-3xl font-semibold text-[#0e6f62]">{card.value}</p>
            </article>
          ))}
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Active Users This Week</p>
            <p className="mt-2 text-3xl font-semibold text-[#103c35]">{overview.activeUsersThisWeek}</p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">New Users This Month</p>
            <p className="mt-2 text-3xl font-semibold text-[#103c35]">{overview.newUsersThisMonth}</p>
          </article>
        </section>

        <section>
          <AdminDailySessionsChart data={activity.sessionsPerDay} />
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Top 10 Most Active Users</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Minutes</th>
                    <th className="px-3 py-2">XP</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.topActiveUsers.length === 0 ? (
                    <tr>
                      <td className="px-3 py-4 text-slate-500" colSpan={4}>
                        No activity records yet.
                      </td>
                    </tr>
                  ) : (
                    activity.topActiveUsers.map((row) => (
                      <tr key={row.userId} className="border-b border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-900">{row.name}</td>
                        <td className="px-3 py-2 text-slate-700">{row.email || "-"}</td>
                        <td className="px-3 py-2 text-slate-700">{row.totalMinutes}</td>
                        <td className="px-3 py-2 text-slate-700">{row.xp}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Least Active Users</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Minutes</th>
                    <th className="px-3 py-2">XP</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.leastActiveUsers.length === 0 ? (
                    <tr>
                      <td className="px-3 py-4 text-slate-500" colSpan={4}>
                        No activity records yet.
                      </td>
                    </tr>
                  ) : (
                    activity.leastActiveUsers.map((row) => (
                      <tr key={row.userId} className="border-b border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-900">{row.name}</td>
                        <td className="px-3 py-2 text-slate-700">{row.email || "-"}</td>
                        <td className="px-3 py-2 text-slate-700">{row.totalMinutes}</td>
                        <td className="px-3 py-2 text-slate-700">{row.xp}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Most Popular Subjects</h2>
          <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {activity.popularSubjects.length === 0 ? (
              <p className="text-sm text-slate-500">No subject records yet.</p>
            ) : (
              activity.popularSubjects.map((subject) => (
                <article key={subject.name} className="rounded-lg border border-slate-200 p-3">
                  <p className="font-medium text-slate-800">{subject.name}</p>
                  <p className="text-xs text-slate-500">{subject.count} entries</p>
                </article>
              ))
            )}
          </div>
        </section>
    </div>
  );
}
