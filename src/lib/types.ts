export type StudyPreference = "morning" | "afternoon" | "night" | "evening" | "mixed";
export type CourseType = "exam-heavy" | "project-heavy";
export type StudyStyle = "silent" | "discussion" | "accountability";
export type SessionLength = 25 | 50 | 90;
export type Difficulty = "easy" | "medium" | "moderate" | "hard";
export type EnergyLevel = "light" | "deep" | "recovery";
export type TaskStatus = "todo" | "done" | "missed";
export type TaskKind = "study" | "revision" | "assignment";
export type TopicStatus = "confusing" | "needs_revision" | "mastered";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  campus: string;
  course: string;
  degree: string;
  year: string;
  semester: string;
  timezone: string;
  profilePicUrl?: string;
  courseType: CourseType;
  classSchedule: string[];
  cgpaTarget?: string;
  subjectGoals: string[];
  studyPreference: StudyPreference;
  studyStyle: StudyStyle;
  sessionLength: SessionLength;
  languagePreference: string;
  difficultyAreas: string[];
  firstGoal: string;
  fieldOfStudy?: string;
  dailyStudyHours?: number;
  onboardingCompleted?: boolean;
  energyInfoSeen?: boolean;
  createdAt: string;
}

export interface Subject {
  id: string;
  userId: string;
  name: string;
  difficulty: Difficulty;
  syllabus: string[];
}

export interface Exam {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  date: string;
}

export interface Task {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  kind: TaskKind;
  energy: EnergyLevel;
  status: TaskStatus;
  plannedDate: string;
  dueDate?: string;
  estimatedMinutes: number;
  createdAt: string;
  completedAt?: string;
  origin: "generated" | "manual" | "rescheduled";
  rescheduledFromTaskId?: string;
}

export interface TopicTag {
  id: string;
  userId: string;
  subjectId: string;
  topic: string;
  status: TopicStatus;
  createdAt: string;
}

export interface PeerReputation {
  clarity: number;
  consistency: number;
  helpfulness: number;
}

export interface PeerProfile {
  id: string;
  name: string;
  campus: string;
  masteredTopics: string[];
  reputation: PeerReputation;
  sessionsCompleted: number;
}

export interface PeerSession {
  id: string;
  userId: string;
  peerId: string;
  topic: string;
  durationMinutes: number;
  mode: "anonymous" | "named";
  status: "suggested" | "scheduled" | "completed";
  scheduledAt: string;
  impactScore: number;
}

export interface PilotLead {
  id: string;
  name: string;
  email: string;
  campus: string;
  program: string;
  message: string;
  createdAt: string;
}

export interface CampusMindDB {
  users: UserProfile[];
  subjects: Subject[];
  exams: Exam[];
  tasks: Task[];
  topicTags: TopicTag[];
  peers: PeerProfile[];
  peerSessions: PeerSession[];
  pilotLeads: PilotLead[];
}

