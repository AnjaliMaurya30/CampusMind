import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { readDb } from "@/lib/db";
import { matchPeers } from "@/lib/peer";

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json();
    const topic = String(body.topic ?? "").trim();

    if (!topic) {
      return fail("Topic is required for peer matching.");
    }

    const db = await readDb(auth);

    return ok(
      matchPeers(db, {
        userId: auth.userId,
        topic,
        anonymous: Boolean(body.anonymous),
      }),
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not match peers.", 500);
  }
}
