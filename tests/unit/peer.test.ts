import { describe, expect, test } from "vitest";

import { matchPeers } from "@/lib/peer";
import { createSeedData } from "@/lib/seed";

describe("peer matching unit", () => {
  test("returns candidates for mastered topic", () => {
    const userId = "user_peer";
    const db = createSeedData(userId, "peer@example.com");
    db.users[0].campus = "CampusMind Community";

    const result = matchPeers(db, {
      userId,
      topic: "dynamic",
      anonymous: false,
    });

    expect(result.candidates.length).toBeGreaterThan(0);
    expect(result.candidates[0].name).toBeTruthy();
  });

  test("anonymous mode hides peer names", () => {
    const userId = "user_peer_anon";
    const db = createSeedData(userId, "peeranon@example.com");
    db.users[0].campus = "CampusMind Community";

    const result = matchPeers(db, {
      userId,
      topic: "graph",
      anonymous: true,
    });

    if (result.candidates.length > 0) {
      expect(result.candidates[0].name).toBe("Anonymous Peer");
    }
  });
});
