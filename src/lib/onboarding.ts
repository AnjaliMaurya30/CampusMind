import { studyPreferenceFromProfile } from "@/lib/profile";
import type { CampusMindDB, Difficulty } from "@/lib/types";

type OnboardingSubject = {
  name: string;
  difficulty: Difficulty | "moderate";
};

function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "student";
  const normalized = local.replace(/[._-]+/g, " ").trim();
  if (!normalized) {
    return "Student";
  }

  return normalized
    .split(" ")
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}

function toWorkspaceDifficulty(value: Difficulty | "moderate"): Difficulty {
  if (value === "moderate") {
    return "medium";
  }

  return value;
}

export function createOnboardedUser(
  db: CampusMindDB,
  payload: {
    userId: string;
    email: string;
    fieldOfStudy: string;
    semester: number;
    preferredStudyTime: "morning" | "afternoon" | "evening";
    dailyStudyHours: number;
    energyInfoSeen: boolean;
    subjects: OnboardingSubject[];
  },
) {
  const now = new Date().toISOString();
  const userId = payload.userId;

  const existingUserIndex = db.users.findIndex((entry) => entry.id === userId);
  const existingUser = existingUserIndex >= 0 ? db.users[existingUserIndex] : undefined;

  const nextUser = {
    id: userId,
    name: existingUser?.name || nameFromEmail(payload.email),
    email: payload.email,
    campus: existingUser?.campus || "CampusMind Community",
    course: payload.fieldOfStudy,
    degree: payload.fieldOfStudy,
    year: existingUser?.year || "",
    semester: `Semester ${payload.semester}`,
    timezone: existingUser?.timezone || "UTC",
    profilePicUrl: existingUser?.profilePicUrl,
    courseType: existingUser?.courseType ?? "exam-heavy",
    classSchedule: existingUser?.classSchedule ?? [],
    cgpaTarget: existingUser?.cgpaTarget,
    subjectGoals: existingUser?.subjectGoals ?? [],
    studyPreference: studyPreferenceFromProfile(payload.preferredStudyTime),
    studyStyle: existingUser?.studyStyle ?? "silent",
    sessionLength: existingUser?.sessionLength ?? 50,
    languagePreference: existingUser?.languagePreference ?? "English",
    difficultyAreas: existingUser?.difficultyAreas ?? [],
    firstGoal: existingUser?.firstGoal ?? "",
    fieldOfStudy: payload.fieldOfStudy,
    dailyStudyHours: payload.dailyStudyHours,
    onboardingCompleted: true,
    energyInfoSeen: payload.energyInfoSeen,
    createdAt: existingUser?.createdAt ?? now,
  };

  if (existingUserIndex >= 0) {
    db.users[existingUserIndex] = nextUser;
  } else {
    db.users.push(nextUser);
  }

  db.subjects = db.subjects.filter((subject) => subject.userId !== userId);
  db.exams = db.exams.filter((exam) => exam.userId !== userId);
  db.tasks = db.tasks.filter((task) => task.userId !== userId);
  db.topicTags = db.topicTags.filter((tag) => tag.userId !== userId);
  db.peerSessions = db.peerSessions.filter((session) => session.userId !== userId);

  payload.subjects.forEach((subject, index) => {
    db.subjects.push({
      id: `sub_${userId.slice(0, 8)}_${index + 1}`,
      userId,
      name: subject.name,
      difficulty: toWorkspaceDifficulty(subject.difficulty),
      syllabus: [`${subject.name} fundamentals`, `${subject.name} practice set`],
    });
  });

  return {
    userId,
    message: "Onboarding complete. Your planner starts empty and will grow with your activity.",
  };
}
