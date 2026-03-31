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

vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  return {
    ...actual,
    updateDb: vi.fn(),
  };
});

import { POST } from "@/app/api/planner/generate/route";
import { requireOnboardedAuth } from "@/lib/auth-server";
import { updateDb } from "@/lib/db";

describe("POST /api/planner/generate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("returns generated planner payload for authenticated user", async () => {
    const userId = "user_api_planner";

    vi.mocked(requireOnboardedAuth).mockResolvedValue({
      userId,
      email: "planner-api@example.com",
      user: { id: userId, email: "planner-api@example.com" } as never,
      profile: {
        id: userId,
        onboardingCompleted: true,
        fieldOfStudy: "Computer Science",
        semester: 4,
        preferredStudyTime: "morning",
        dailyStudyHours: 3,
        energyInfoSeen: true,
        subjects: [],
      },
    });

    vi.mocked(updateDb).mockImplementation(async (auth, updater) => {
      const db = createSeedData(auth.userId, auth.email);
      return updater(db);
    });

    const request = new Request("http://localhost/api/planner/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    const response = await POST(request);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toHaveProperty("created");
    expect(payload).toHaveProperty("planner");
  });
});
