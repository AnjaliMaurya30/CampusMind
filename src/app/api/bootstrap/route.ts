import { AuthError, requireAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { readDb } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const db = await readDb(auth);
    const user = db.users.find((entry) => entry.id === auth.userId);

    const subjects = db.subjects
      .filter((subject) => subject.userId === auth.userId)
      .map((subject) => ({ id: subject.id, name: subject.name, difficulty: subject.difficulty }));

    return ok({
      userId: auth.userId,
      user,
      subjects,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load bootstrap data.", 500);
  }
}
