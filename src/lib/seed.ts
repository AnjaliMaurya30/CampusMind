import type { CampusMindDB } from "@/lib/types";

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

export function createSeedData(userId: string, email: string): CampusMindDB {
  const now = new Date().toISOString();

  return {
    users: [
      {
        id: userId,
        name: nameFromEmail(email),
        email,
        campus: "",
        course: "",
        degree: "",
        year: "",
        semester: "",
        timezone: "UTC",
        profilePicUrl: undefined,
        courseType: "exam-heavy",
        classSchedule: [],
        cgpaTarget: undefined,
        subjectGoals: [],
        studyPreference: "mixed",
        studyStyle: "silent",
        sessionLength: 50,
        languagePreference: "English",
        difficultyAreas: [],
        firstGoal: "",
        fieldOfStudy: "",
        dailyStudyHours: 0,
        onboardingCompleted: false,
        energyInfoSeen: false,
        createdAt: now,
      },
    ],
    subjects: [],
    exams: [],
    tasks: [],
    topicTags: [],
    peers: [
      {
        id: "peer_1",
        name: "Rhea",
        campus: "CampusMind Community",
        masteredTopics: ["Dynamic Programming", "Graphs", "Trees"],
        reputation: { clarity: 4.7, consistency: 4.5, helpfulness: 4.8 },
        sessionsCompleted: 33,
      },
      {
        id: "peer_2",
        name: "Kunal",
        campus: "CampusMind Community",
        masteredTopics: ["SQL Joins", "Normalization", "Transactions"],
        reputation: { clarity: 4.4, consistency: 4.6, helpfulness: 4.6 },
        sessionsCompleted: 21,
      },
      {
        id: "peer_3",
        name: "Isha",
        campus: "CampusMind Community",
        masteredTopics: ["Combinatorics", "Logic", "Graph Theory"],
        reputation: { clarity: 4.9, consistency: 4.8, helpfulness: 4.9 },
        sessionsCompleted: 40,
      },
    ],
    peerSessions: [],
    pilotLeads: [],
  };
}
