import { AuthError, requireAuth } from "@/lib/auth-server";
import { fail, ok } from "@/lib/api";
import { getOrCreateProfile } from "@/lib/profile";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const profile = await getOrCreateProfile(auth);

    return ok({
      role: profile.role,
      onboardingCompleted: profile.onboardingCompleted,
      profile: {
        fieldOfStudy: profile.fieldOfStudy,
        semester: profile.semester,
        preferredStudyTime: profile.preferredStudyTime,
        dailyStudyHours: profile.dailyStudyHours,
        energyInfoSeen: profile.energyInfoSeen,
      },
      subjects: profile.subjects,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }

    return fail("Could not load onboarding status.", 500);
  }
}
