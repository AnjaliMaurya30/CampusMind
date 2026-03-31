import { AuthError, requireOnboardedAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { readDb, updateDb } from "@/lib/db";
import { listTopicTags, upsertTopicTag } from "@/lib/peer";
import type { TopicStatus } from "@/lib/types";

const ALLOWED_STATUS: TopicStatus[] = ["confusing", "needs_revision", "mastered"];

export async function GET(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const db = await readDb(auth);

    return ok({ topics: listTopicTags(db, auth.userId) });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load topic tags.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireOnboardedAuth(request);
    const body = await request.json();
    const topic = String(body.topic ?? "").trim();
    const subjectId = String(body.subjectId ?? "").trim();
    const status = String(body.status ?? "confusing") as TopicStatus;

    if (!topic || !subjectId) {
      return fail("Topic and subject are required.");
    }

    if (!ALLOWED_STATUS.includes(status)) {
      return fail("Invalid topic status.");
    }

    const payload = await updateDb(auth, (db) => {
      const tag = upsertTopicTag(db, { userId: auth.userId, subjectId, topic, status });
      return { tag };
    });

    return ok(payload, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not save topic tag.", 500);
  }
}
