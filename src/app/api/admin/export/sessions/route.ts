import { AdminApiError, requireAdminApiSession } from "@/lib/admin-auth";
import { toCsv } from "@/lib/csv";
import { getSessionExportRows } from "@/lib/admin-data";

export async function GET() {
  try {
    const { supabase } = await requireAdminApiSession();
    const sessions = await getSessionExportRows(supabase);
    const csv = toCsv(
      sessions.map((row) => ({
        id: row.id,
        user_id: row.userId,
        user_name: row.userName,
        user_email: row.userEmail,
        duration_minutes: row.durationMinutes,
        difficulty: row.difficulty,
        created_at: row.createdAt,
      })),
    );

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="campusmind-sessions.csv"',
      },
    });
  } catch (error) {
    if (error instanceof AdminApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Failed to export sessions." }, { status: 500 });
  }
}
