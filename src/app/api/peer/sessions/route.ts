import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { syncPeerMilestones } from "@/lib/gamification";
import { getUpcomingPeerSessions, schedulePeerSession } from "@/lib/peer-exchange";

export async function GET(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const matchId = new URL(request.url).searchParams.get("match_id") ?? undefined;
    const payload = await getUpcomingPeerSessions(auth.userId, matchId);

    return ok(payload);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load peer sessions.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json();
    const matchId = String(body.match_id ?? "").trim();
    const scheduledAt = String(body.scheduled_at ?? "").trim();
    const durationMinutes = Number(body.duration_minutes ?? 50);
    const topic = body.topic == null ? null : String(body.topic).trim();

    if (!matchId || !scheduledAt) {
      return fail("match_id and scheduled_at are required.");
    }

    if (Number.isNaN(Date.parse(scheduledAt))) {
      return fail("scheduled_at must be a valid ISO datetime.");
    }

    const payload = await schedulePeerSession(auth.userId, {
      match_id: matchId,
      scheduled_at: scheduledAt,
      duration_minutes: Number.isFinite(durationMinutes) ? durationMinutes : 50,
      topic,
    });
    await syncPeerMilestones(auth.userId);

    return ok(payload, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail(error instanceof Error ? error.message : "Could not schedule peer session.", 500);
  }
}
