import { AdminApiError, requireAdminApiSession } from "@/lib/admin-auth";
import { getOverviewStats } from "@/lib/admin-data";
import { toCsv } from "@/lib/csv";

export async function GET() {
  try {
    const { supabase } = await requireAdminApiSession();
    const overview = await getOverviewStats(supabase);

    const weeklySummaryRows = [
      { metric: "generated_at", value: new Date().toISOString() },
      { metric: "total_users", value: overview.totalUsers },
      { metric: "total_tasks", value: overview.totalTasks },
      { metric: "total_study_sessions", value: overview.totalStudySessions },
      { metric: "total_study_minutes", value: overview.totalStudyMinutes },
      { metric: "average_minutes_per_user", value: overview.avgMinutesPerUser },
      { metric: "active_users_this_week", value: overview.activeUsersThisWeek },
      { metric: "new_users_this_month", value: overview.newUsersThisMonth },
    ];

    const csv = toCsv(weeklySummaryRows);

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="campusmind-weekly-summary.csv"',
      },
    });
  } catch (error) {
    if (error instanceof AdminApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Failed to generate weekly summary." }, { status: 500 });
  }
}
