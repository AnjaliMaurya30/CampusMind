import { AuthError, requireAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { updateDb } from "@/lib/db";
import { createOnboardedUser } from "@/lib/onboarding";
import { completeOnboarding, getOrCreateProfile } from "@/lib/profile";
import type { Difficulty } from "@/lib/types";

const ALLOWED_DIFFICULTIES: Array<Difficulty | "moderate"> = [
  "easy",
  "medium",
  "moderate",
  "hard",
];
const ALLOWED_STUDY_TIMES = ["morning", "afternoon", "evening"] as const;

function isStudyTime(value: string): value is (typeof ALLOWED_STUDY_TIMES)[number] {
  return ALLOWED_STUDY_TIMES.includes(value as (typeof ALLOWED_STUDY_TIMES)[number]);
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    const body = await request.json();

    const profile = await getOrCreateProfile(auth);
    if (profile.role === "admin") {
      return ok({
        userId: auth.userId,
        message: "Admin users skip onboarding.",
      });
    }

    if (profile.onboardingCompleted) {
      return ok({
        userId: auth.userId,
        message: "Onboarding is already complete.",
      });
    }

    const fieldOfStudy = String(body.fieldOfStudy ?? "").trim();
    const semester = Number(body.semester);
    const preferredStudyTime = String(body.preferredStudyTime ?? "").trim().toLowerCase();
    const dailyStudyHours = Number(body.dailyStudyHours);
    const energyInfoSeen = Boolean(body.energyInfoSeen);

    const subjects: Array<{ name: string; difficulty: Difficulty | "moderate" }> = Array.isArray(
      body.subjects,
    )
      ? body.subjects
          .map((subject: Record<string, unknown>) => ({
            name: String(subject.name ?? "").trim(),
            difficulty: String(subject.difficulty ?? "moderate") as Difficulty | "moderate",
          }))
          .filter((subject: { name: string }) => subject.name.length > 0)
      : [];

    if (!fieldOfStudy) {
      return fail("Field of study is required.");
    }

    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      return fail("Semester must be between 1 and 8.");
    }

    if (!isStudyTime(preferredStudyTime)) {
      return fail("Preferred study time must be Morning, Afternoon, or Evening.");
    }

    if (!Number.isInteger(dailyStudyHours) || dailyStudyHours < 1 || dailyStudyHours > 6) {
      return fail("Daily study hours must be between 1 and 6.");
    }

    if (subjects.length === 0) {
      return fail("Add at least one subject.");
    }

    if (subjects.some((subject) => !ALLOWED_DIFFICULTIES.includes(subject.difficulty))) {
      return fail("One or more subjects has invalid difficulty.");
    }

    await completeOnboarding(auth, {
      fieldOfStudy,
      semester,
      preferredStudyTime,
      dailyStudyHours,
      energyInfoSeen,
      subjects,
    });

    const payload = await updateDb(auth, (db) =>
      createOnboardedUser(db, {
        userId: auth.userId,
        email: auth.email,
        fieldOfStudy,
        semester,
        preferredStudyTime,
        dailyStudyHours,
        energyInfoSeen,
        subjects,
      }),
    );

    return ok(payload, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Failed to complete onboarding.", 500);
  }
}
