import { generateId } from "@/lib/db";
import type { CampusMindDB, TopicStatus } from "@/lib/types";

export function listTopicTags(db: CampusMindDB, userId: string) {
  const subjectMap = new Map(
    db.subjects
      .filter((subject) => subject.userId === userId)
      .map((subject) => [subject.id, subject.name]),
  );

  return db.topicTags
    .filter((tag) => tag.userId === userId)
    .map((tag) => ({
      ...tag,
      subjectName: subjectMap.get(tag.subjectId) ?? "General",
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function upsertTopicTag(
  db: CampusMindDB,
  input: {
    userId: string;
    subjectId: string;
    topic: string;
    status: TopicStatus;
  },
) {
  const existing = db.topicTags.find(
    (tag) =>
      tag.userId === input.userId &&
      tag.subjectId === input.subjectId &&
      tag.topic.toLowerCase() === input.topic.toLowerCase(),
  );

  if (existing) {
    existing.status = input.status;
    existing.createdAt = new Date().toISOString();
    return existing;
  }

  const tag = {
    id: generateId("tag"),
    userId: input.userId,
    subjectId: input.subjectId,
    topic: input.topic,
    status: input.status,
    createdAt: new Date().toISOString(),
  };

  db.topicTags.push(tag);
  return tag;
}

function reputationScore(reputation: {
  clarity: number;
  consistency: number;
  helpfulness: number;
}): number {
  return reputation.clarity * 0.4 + reputation.consistency * 0.25 + reputation.helpfulness * 0.35;
}

export function matchPeers(
  db: CampusMindDB,
  input: { userId: string; topic: string; anonymous?: boolean },
) {
  const user = db.users.find((entry) => entry.id === input.userId);
  if (!user) {
    throw new Error("User not found");
  }

  const normalizedTopic = input.topic.toLowerCase();

  const candidates = db.peers
    .filter((peer) => peer.campus === user.campus)
    .filter((peer) =>
      peer.masteredTopics.some((topic) => topic.toLowerCase().includes(normalizedTopic)),
    )
    .sort((a, b) => {
      const scoreA = reputationScore(a.reputation) + a.sessionsCompleted / 100;
      const scoreB = reputationScore(b.reputation) + b.sessionsCompleted / 100;
      return scoreB - scoreA;
    })
    .slice(0, 3)
    .map((peer) => ({
      id: peer.id,
      name: input.anonymous ? "Anonymous Peer" : peer.name,
      campus: peer.campus,
      reputation: peer.reputation,
      sessionsCompleted: peer.sessionsCompleted,
    }));

  const groupFallback = db.topicTags
    .filter((tag) =>
      tag.topic.toLowerCase().includes(normalizedTopic) &&
      ["confusing", "needs_revision"].includes(tag.status),
    )
    .length;

  return {
    candidates,
    groupFallbackCount: groupFallback,
    note:
      candidates.length > 0
        ? "Matched by topic mastery and support quality."
        : "No direct peer match yet. You can start a small struggle group.",
  };
}

export function listPeerSessions(db: CampusMindDB, userId: string) {
  return db.peerSessions
    .filter((session) => session.userId === userId)
    .map((session) => {
      const peer = db.peers.find((entry) => entry.id === session.peerId);
      return {
        ...session,
        peerName: session.mode === "anonymous" ? "Anonymous Peer" : peer?.name ?? "Peer",
      };
    })
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
}

export function schedulePeerSession(
  db: CampusMindDB,
  input: {
    userId: string;
    peerId: string;
    topic: string;
    durationMinutes: number;
    mode: "anonymous" | "named";
    scheduledAt: string;
  },
) {
  const session = {
    id: generateId("session"),
    userId: input.userId,
    peerId: input.peerId,
    topic: input.topic,
    durationMinutes: input.durationMinutes,
    mode: input.mode,
    status: "scheduled" as const,
    scheduledAt: input.scheduledAt,
    impactScore: 0,
  };

  db.peerSessions.push(session);
  return session;
}

