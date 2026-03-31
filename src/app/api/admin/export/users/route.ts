import { AdminApiError, requireAdminApiSession } from "@/lib/admin-auth";
import { toCsv } from "@/lib/csv";
import { getUserStatsForExport } from "@/lib/admin-data";

export async function GET() {
  try {
    const { supabase } = await requireAdminApiSession();
    const users = await getUserStatsForExport(supabase);
    const csv = toCsv(
      users.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        semester: row.semester ?? "",
        field_of_study: row.fieldOfStudy ?? "",
        role: row.role,
        onboarding_completed: row.onboardingCompleted,
        xp: row.xp,
        level: row.level,
        total_minutes: row.totalMinutes,
        best_streak: row.bestStreak,
      })),
    );

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="campusmind-users.csv"',
      },
    });
  } catch (error) {
    if (error instanceof AdminApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Failed to export users." }, { status: 500 });
  }
}
