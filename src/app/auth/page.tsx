"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { SectionCard } from "@/components/SectionCard";
import type { OnboardingStatusPayload } from "@/hooks/useOnboardingGate";
import { setOnboardingStatusCache } from "@/hooks/useOnboardingGate";
import { apiGet } from "@/lib/client-api";
import { getSupabaseClient } from "@/lib/supabase-client";

export default function AuthPage() {
  const router = useRouter();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setStatus("");

    try {
      const supabase = getSupabaseClient();
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) {
          throw error;
        }

        setStatus(
          "Account created. Check your email for verification if confirmation is enabled, then sign in.",
        );
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          throw error;
        }

        const accessToken = data.session?.access_token;
        if (accessToken) {
          await fetch("/api/auth/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accessToken }),
          });
        }

        const onboarding = await apiGet<OnboardingStatusPayload>("/api/onboarding/status");
        if (data.user?.id) {
          setOnboardingStatusCache(data.user.id, onboarding);
        }

        if (onboarding.role === "admin") {
          router.push("/admin");
        } else {
          router.push(onboarding.onboardingCompleted ? "/dashboard" : "/onboarding");
        }
      }
    } catch (authError) {
      setStatus(authError instanceof Error ? authError.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto grid w-full max-w-4xl gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <SectionCard
          title="A calmer way to run your semester"
          subtitle="Planning, peer learning, and insights in one warm workspace."
          className="bg-[linear-gradient(180deg,rgba(255,246,240,0.98),rgba(255,235,222,0.92))]"
        >
          <div className="grid gap-4">
            <div className="rounded-[26px] border border-white/80 bg-white/70 p-5">
              <p className="text-sm font-semibold text-[#2d2943]">What changes after sign in</p>
              <div className="mt-4 grid gap-3 text-sm text-slate-600">
                <p>Build a realistic plan with only a few high-value tasks each day.</p>
                <p>Find the right peer when a topic starts slipping instead of waiting too long.</p>
                <p>Watch your study rhythm through insights, not guilt-driven streak pressure.</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[22px] bg-white/72 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#dd7f53]">Plan</p>
                <p className="mt-2 text-sm text-slate-700">Weekly pacing from deadlines and energy.</p>
              </div>
              <div className="rounded-[22px] bg-white/72 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#dd7f53]">Peer</p>
                <p className="mt-2 text-sm text-slate-700">Structured help requests and fast matches.</p>
              </div>
              <div className="rounded-[22px] bg-white/72 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#dd7f53]">Reflect</p>
                <p className="mt-2 text-sm text-slate-700">See patterns before burnout takes over.</p>
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Sign in to CampusMind"
          subtitle="Secure authentication powered by Supabase."
        >
          <form className="grid gap-3" onSubmit={submit}>
            <div className="flex gap-2 text-sm">
              <button
                type="button"
                onClick={() => setMode("signin")}
                className={`rounded-full px-3 py-1 ${
                  mode === "signin" ? "bg-[#0e6f62] text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`rounded-full px-3 py-1 ${
                  mode === "signup" ? "bg-[#0e6f62] text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                Sign Up
              </button>
            </div>

            <input
              required
              type="email"
              placeholder="College email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />

            <input
              required
              type="password"
              placeholder="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />

            <button
              disabled={loading}
              type="submit"
              className="w-fit rounded-full bg-[#0e6f62] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {loading
                ? "Please wait..."
                : mode === "signin"
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>

          {status ? <p className="mt-3 text-sm text-slate-700">{status}</p> : null}

          <p className="mt-4 text-sm text-slate-600">
            New users are guided to onboarding before dashboard access.
          </p>
        </SectionCard>
      </div>
    </AppShell>
  );
}
