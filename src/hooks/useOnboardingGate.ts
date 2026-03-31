"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuthSession } from "@/hooks/useAuthSession";
import { apiGet } from "@/lib/client-api";

type GuardMode = "protected" | "onboarding";

export type OnboardingStatusPayload = {
  role: "student" | "admin" | "moderator";
  onboardingCompleted: boolean;
  profile: {
    fieldOfStudy: string | null;
    semester: number | null;
    preferredStudyTime: "morning" | "afternoon" | "evening" | null;
    dailyStudyHours: number | null;
    energyInfoSeen: boolean;
  };
  subjects: Array<{
    id: string;
    name: string;
    difficulty: "easy" | "moderate" | "hard";
  }>;
};

type CacheEntry = {
  payload: OnboardingStatusPayload;
  expiresAt: number;
};

const CACHE_TTL_MS = 60_000;
const onboardingCache = new Map<string, CacheEntry>();

function getCachedStatus(userId: string): OnboardingStatusPayload | null {
  const cached = onboardingCache.get(userId);
  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    onboardingCache.delete(userId);
    return null;
  }

  return cached.payload;
}

export function setOnboardingStatusCache(userId: string, payload: OnboardingStatusPayload) {
  onboardingCache.set(userId, {
    payload,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export function clearOnboardingStatusCache(userId?: string) {
  if (userId) {
    onboardingCache.delete(userId);
    return;
  }

  onboardingCache.clear();
}

export function useOnboardingGate(mode: GuardMode) {
  const router = useRouter();
  const { user, ready } = useAuthSession();
  const userId = user?.id;
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<OnboardingStatusPayload | null>(null);

  useEffect(() => {
    let active = true;

    if (!ready) {
      setLoading(true);
      return () => {
        active = false;
      };
    }

    if (!user || !userId) {
      setStatus(null);
      setLoading(false);
      router.replace("/auth/signin");
      return () => {
        active = false;
      };
    }

    const cached = getCachedStatus(userId);
    if (cached) {
      setStatus(cached);
      setLoading(false);

      if (cached.role === "admin") {
        router.replace("/admin");
      } else if (mode === "protected" && !cached.onboardingCompleted) {
        router.replace("/onboarding");
      } else if (mode === "onboarding" && cached.onboardingCompleted) {
        router.replace("/dashboard");
      }

      return () => {
        active = false;
      };
    }

    setLoading(true);

    void apiGet<OnboardingStatusPayload>("/api/onboarding/status")
      .then((payload) => {
        if (!active) {
          return;
        }

        setStatus(payload);
        setOnboardingStatusCache(userId, payload);

        if (payload.role === "admin") {
          router.replace("/admin");
          return;
        }

        if (mode === "protected" && !payload.onboardingCompleted) {
          router.replace("/onboarding");
          return;
        }

        if (mode === "onboarding" && payload.onboardingCompleted) {
          router.replace("/dashboard");
        }
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setStatus(null);
        router.replace("/auth/signin");
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [mode, ready, router, user, userId]);

  const isAllowed = Boolean(
    ready &&
      user &&
      status &&
      status.role !== "admin" &&
      ((mode === "protected" && status.onboardingCompleted) ||
        (mode === "onboarding" && !status.onboardingCompleted)),
  );

  return {
    user,
    ready,
    status,
    loading,
    isAllowed,
  };
}
