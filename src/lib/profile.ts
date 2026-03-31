import type { AuthContext } from "@/lib/db";
import { dbQuery, withDbTransaction } from "@/lib/db";
import type { Difficulty, StudyPreference } from "@/lib/types";

export type AppRole = "student" | "admin" | "moderator";

export type ProfileSubject = {
  id: string;
  name: string;
  difficulty: "easy" | "moderate" | "hard";
};

export type OnboardingProfile = {
  id: string;
  role: AppRole;
  onboardingCompleted: boolean;
  fieldOfStudy: string | null;
  semester: number | null;
  preferredStudyTime: "morning" | "afternoon" | "evening" | null;
  dailyStudyHours: number | null;
  energyInfoSeen: boolean;
  subjects: ProfileSubject[];
};

type ProfileRow = {
  id: string;
  role: string;
  onboarding_completed: boolean;
  field_of_study: string | null;
  semester: number | null;
  preferred_study_time: string | null;
  daily_study_hours: number | null;
  energy_info_seen: boolean;
};

type SubjectRow = {
  id: string;
  name: string;
  difficulty: string;
};

function normalizeDifficulty(
  value: Difficulty | "moderate",
): "easy" | "moderate" | "hard" {
  if (value === "medium") {
    return "moderate";
  }

  if (value === "easy" || value === "hard") {
    return value;
  }

  return "moderate";
}

function normalizeStudyTime(
  value: string | null,
): "morning" | "afternoon" | "evening" | null {
  if (!value) {
    return null;
  }

  if (value === "morning" || value === "afternoon") {
    return value;
  }

  return "evening";
}

function normalizeRole(value: string | null | undefined): AppRole {
  if (value === "admin" || value === "moderator") {
    return value;
  }

  return "student";
}

async function getProfileRow(userId: string): Promise<ProfileRow> {
  const result = await dbQuery<ProfileRow>(
    `
      SELECT
        id::text,
        role,
        onboarding_completed,
        field_of_study,
        semester,
        preferred_study_time,
        daily_study_hours,
        energy_info_seen
      FROM profiles
      WHERE id = $1::uuid
      LIMIT 1
    `,
    [userId],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("Profile record is missing.");
  }

  return row;
}

async function getSubjectRows(userId: string): Promise<SubjectRow[]> {
  const result = await dbQuery<SubjectRow>(
    `
      SELECT id::text, name, difficulty
      FROM subjects
      WHERE user_id = $1::uuid
      ORDER BY created_at ASC
    `,
    [userId],
  );

  return result.rows;
}

function toOnboardingProfile(
  profileRow: ProfileRow,
  subjectRows: SubjectRow[],
): OnboardingProfile {
  return {
    id: profileRow.id,
    role: normalizeRole(profileRow.role),
    onboardingCompleted: profileRow.onboarding_completed,
    fieldOfStudy: profileRow.field_of_study,
    semester: profileRow.semester,
    preferredStudyTime: normalizeStudyTime(profileRow.preferred_study_time),
    dailyStudyHours: profileRow.daily_study_hours,
    energyInfoSeen: Boolean(profileRow.energy_info_seen),
    subjects: subjectRows.map((subject) => ({
      id: subject.id,
      name: subject.name,
      difficulty: normalizeDifficulty(subject.difficulty as Difficulty | "moderate"),
    })),
  };
}

export async function getOrCreateProfile(auth: AuthContext): Promise<OnboardingProfile> {
  await dbQuery(
    `
      INSERT INTO profiles (id, email, onboarding_completed, energy_info_seen)
      VALUES ($1::uuid, $2, FALSE, FALSE)
      ON CONFLICT (id) DO NOTHING
    `,
    [auth.userId, auth.email],
  );

  const profileRow = await getProfileRow(auth.userId);
  const subjectRows = await getSubjectRows(auth.userId);
  return toOnboardingProfile(profileRow, subjectRows);
}

export async function completeOnboarding(
  auth: AuthContext,
  payload: {
    fieldOfStudy: string;
    semester: number;
    preferredStudyTime: "morning" | "afternoon" | "evening";
    dailyStudyHours: number;
    energyInfoSeen: boolean;
    subjects: Array<{ name: string; difficulty: Difficulty | "moderate" }>;
  },
): Promise<OnboardingProfile> {
  await withDbTransaction(async (client) => {
    await client.query(
      `
        INSERT INTO profiles (
          id,
          email,
          onboarding_completed,
          field_of_study,
          semester,
          preferred_study_time,
          daily_study_hours,
          energy_info_seen,
          updated_at
        )
        VALUES ($1::uuid, $2, TRUE, $3, $4, $5, $6, $7, NOW())
        ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email,
          onboarding_completed = TRUE,
          field_of_study = EXCLUDED.field_of_study,
          semester = EXCLUDED.semester,
          preferred_study_time = EXCLUDED.preferred_study_time,
          daily_study_hours = EXCLUDED.daily_study_hours,
          energy_info_seen = EXCLUDED.energy_info_seen,
          updated_at = NOW()
      `,
      [
        auth.userId,
        auth.email,
        payload.fieldOfStudy,
        payload.semester,
        payload.preferredStudyTime,
        payload.dailyStudyHours,
        payload.energyInfoSeen,
      ],
    );

    await client.query(`DELETE FROM subjects WHERE user_id = $1::uuid`, [auth.userId]);

    for (const subject of payload.subjects) {
      await client.query(
        `
          INSERT INTO subjects (id, user_id, name, difficulty, created_at)
          VALUES ($1::uuid, $2::uuid, $3, $4, NOW())
        `,
        [crypto.randomUUID(), auth.userId, subject.name, normalizeDifficulty(subject.difficulty)],
      );
    }
  });

  return getOrCreateProfile(auth);
}

export function studyPreferenceFromProfile(
  value: "morning" | "afternoon" | "evening",
): StudyPreference {
  if (value === "evening") {
    return "evening";
  }

  return value;
}
