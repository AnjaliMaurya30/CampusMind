import { beforeEach, describe, expect, test, vi } from "vitest";

import { createSeedData } from "@/lib/seed";

vi.mock("@/lib/auth-server", () => ({
  AuthError: class AuthError extends Error {
    status: number;

    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  },
  requireOnboardedAuth: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  readDb: vi.fn(),
}));

import { POST } from "@/app/api/peer/match/route";
import { requireOnboardedAuth } from "@/lib/auth-server";
import { readDb } from "@/lib/db";

describe("POST /api/peer/match", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("returns peer candidates for authenticated user", async () => {
    const userId = "user_api_peer";

    vi.mocked(requireOnboardedAuth).mockResolvedValue({
      userId,
      email: "peer-api@example.com",
      user: { id: userId, email: "peer-api@example.com" } as never,
      profile: {
        id: userId,
        onboardingCompleted: true,
        fieldOfStudy: "Computer Science",
        semester: 3,
        preferredStudyTime: "evening",
        dailyStudyHours: 2,
        energyInfoSeen: true,
        subjects: [],
      },
    });

    vi.mocked(readDb).mockResolvedValue(createSeedData(userId, "peer-api@example.com"));

    const request = new Request("http://localhost/api/peer/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: "dynamic", anonymous: true }),
    });

    const response = await POST(request);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toHaveProperty("candidates");
    expect(Array.isArray(payload.candidates)).toBe(true);
  });
});
