import Link from "next/link";

import { AdminEngagementChart } from "@/components/admin/AdminEngagementChart";
import {
  getAnalyticsStats,
  getBadgeDistribution,
  getPeerMonitoringStats,
} from "@/lib/admin-data";
import { requireAdminPageSession } from "@/lib/admin-auth";

export default async function AdminAnalyticsPage() {
  const { supabase } = await requireAdminPageSession();
  const [analytics, peerMonitoring, badgeDistribution] = await Promise.all([
    getAnalyticsStats(supabase),
    getPeerMonitoringStats(supabase),
    getBadgeDistribution(supabase),
  ]);

  return (
    <div className="grid gap-6">
      <header className="cm-page-hero">
        <p className="cm-page-eyebrow">Health and activity</p>
        <h1 className="text-3xl font-semibold text-slate-900">System Health Analytics</h1>
        <p className="mt-2 text-sm text-slate-600">
          Platform engagement, peer monitoring, badge distribution, and reports.
        </p>
      </header>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Avg Daily Study Time</p>
            <p className="mt-2 text-2xl font-semibold text-[#0e6f62]">
              {analytics.averageDailyStudyTime} min
            </p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Avg Tasks Per User</p>
            <p className="mt-2 text-2xl font-semibold text-[#0e6f62]">
              {analytics.averageTasksPerUser}
            </p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Deep Sessions</p>
            <p className="mt-2 text-2xl font-semibold text-[#103c35]">{analytics.deepSessions}</p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Light Sessions</p>
            <p className="mt-2 text-2xl font-semibold text-[#103c35]">{analytics.lightSessions}</p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Deep:Light Ratio</p>
            <p className="mt-2 text-2xl font-semibold text-[#103c35]">
              {analytics.deepLightRatio}
            </p>
          </article>
        </section>

        <section>
          <AdminEngagementChart data={analytics.engagementGrowth} />
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Peer Monitoring</h2>
            <div className="mt-3 grid gap-2 text-sm text-slate-700">
              <p>Total peer requests: {peerMonitoring.totalPeerRequests}</p>
              <p>Total active matches: {peerMonitoring.totalActiveMatches}</p>
              <p>Peer sessions scheduled: {peerMonitoring.peerSessionsScheduled}</p>
              <p>Most matched semester: {peerMonitoring.mostMatchedSemester}</p>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Badge Distribution</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="px-3 py-2">Badge</th>
                    <th className="px-3 py-2">Earned</th>
                    <th className="px-3 py-2">Completion Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {badgeDistribution.length === 0 ? (
                    <tr>
                      <td className="px-3 py-4 text-slate-500" colSpan={3}>
                        No badge data available.
                      </td>
                    </tr>
                  ) : (
                    badgeDistribution.map((badge) => (
                      <tr key={badge.badgeId} className="border-b border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-900">{badge.badgeName}</td>
                        <td className="px-3 py-2 text-slate-700">{badge.earnedCount}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {badge.completionRatePercent}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Export Reports</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link
              href="/api/admin/export/users"
              className="rounded-full bg-[#0e6f62] px-5 py-2 text-sm font-semibold text-white"
            >
              Export All Users CSV
            </Link>
            <Link
              href="/api/admin/export/sessions"
              className="rounded-full bg-[#103c35] px-5 py-2 text-sm font-semibold text-white"
            >
              Export Session Data CSV
            </Link>
            <Link
              href="/api/admin/export/weekly-summary"
              className="rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700"
            >
              Generate Weekly Summary
            </Link>
          </div>
        </section>
    </div>
  );
}
