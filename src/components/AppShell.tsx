"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useMemo, useState } from "react";

import { useAuthSession } from "@/hooks/useAuthSession";
import { clearOnboardingStatusCache } from "@/hooks/useOnboardingGate";
import { getSupabaseClient } from "@/lib/supabase-client";

const STUDENT_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/profile", label: "Profile" },
  { href: "/planner", label: "Planner" },
  { href: "/peer-exchange", label: "Peer Exchange" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/insights", label: "Insights" },
  { href: "/study-wrapped", label: "Study Wrapped" },
  { href: "/early-access", label: "Pilot" },
];

const PUBLIC_NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/early-access", label: "Early Access" },
];

const NAV_BADGES: Record<string, string> = {
  Dashboard: "DA",
  Profile: "PR",
  Planner: "PL",
  "Peer Exchange": "PE",
  Leaderboard: "LE",
  Insights: "IN",
  "Study Wrapped": "SW",
  Pilot: "PI",
  Admin: "AD",
  Home: "HO",
  "Early Access": "EA",
};

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuthSession();
  const [role, setRole] = useState<"student" | "admin" | "moderator">("student");

  useEffect(() => {
    let active = true;

    if (!user) {
      setRole("student");
      return () => {
        active = false;
      };
    }

    const loadRole = async () => {
      try {
        const { data, error } = await getSupabaseClient()
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();

        if (!active) {
          return;
        }

        if (!error && (data?.role === "admin" || data?.role === "moderator")) {
          setRole(data.role);
          return;
        }

        setRole("student");
      } catch {
        if (active) {
          setRole("student");
        }
      }
    };

    void loadRole();

    return () => {
      active = false;
    };
  }, [user]);

  const navItems = useMemo(
    () => (role === "admin" ? [...STUDENT_NAV_ITEMS, { href: "/admin", label: "Admin" }] : STUDENT_NAV_ITEMS),
    [role],
  );

  const shellNavItems = user ? navItems : PUBLIC_NAV_ITEMS;
  const activeLabel =
    shellNavItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.label ??
    "CampusMind";

  return (
    <div className="relative min-h-screen overflow-hidden text-slate-900">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-[-8rem] top-[-5rem] h-80 w-80 rounded-full bg-[#f5b58b]/65 blur-3xl" />
        <div className="absolute right-[-6rem] top-[4rem] h-80 w-80 rounded-full bg-[#ffe8d2]/90 blur-3xl" />
        <div className="absolute bottom-[-7rem] left-[34%] h-72 w-72 rounded-full bg-[#f4dcf1]/55 blur-3xl" />
      </div>

      <div className="relative w-full">
        <div className="lg:grid lg:min-h-screen lg:grid-cols-[96px_minmax(0,1fr)]">
          <aside className="border-b border-white/25 bg-[linear-gradient(180deg,#e6895f_0%,#dc774d_42%,#cf6e46_100%)] p-3 text-white lg:min-h-screen lg:border-b-0 lg:border-r lg:border-r-white/18 lg:p-4">
              <div className="flex items-center justify-between gap-3 lg:block">
                <Link href="/" className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-white/18 text-lg font-bold tracking-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] lg:h-12 lg:w-12 lg:rounded-[20px] lg:text-xl">
                  C
                </Link>
                <p className="text-sm font-semibold tracking-[0.18em] text-white/80 lg:hidden">
                  CampusMind
                </p>
              </div>

              <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:mt-8 lg:grid lg:gap-3 lg:overflow-visible lg:pb-0">
                {shellNavItems.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      className={`group flex min-w-[88px] flex-row items-center justify-start gap-2 rounded-[18px] px-3 py-2.5 text-left transition lg:min-w-0 lg:flex-col lg:justify-center lg:gap-0 lg:rounded-[22px] lg:px-2 lg:py-3 lg:text-center ${
                        active
                          ? "bg-white text-[#d87449] shadow-[0_14px_28px_rgba(128,52,20,0.18)]"
                          : "bg-white/10 text-white/92 hover:bg-white/18"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          active ? "bg-[#fff0e6]" : "bg-white/14"
                        }`}
                      >
                        {NAV_BADGES[item.label] ?? item.label.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="text-[11px] font-semibold leading-4 lg:mt-2">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-6 hidden lg:block">
                <div className="rounded-[24px] bg-white/14 p-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/70">Mode</p>
                  <p className="mt-2 text-sm font-semibold text-white">Calm Focus</p>
                </div>
              </div>
          </aside>

          <div className="min-w-0 bg-[linear-gradient(180deg,rgba(255,248,240,0.98),rgba(255,249,243,0.92))]">
            <header className="border-b border-[#f1ddd1] px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-1 flex-col gap-3 xl:flex-row xl:items-center">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#dd7f53]">
                      CampusMind workspace
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold text-[#2d2943]">{activeLabel}</h1>
                  </div>

                  <div className="max-w-2xl flex-1">
                    <div className="flex items-center gap-3 rounded-full border border-[#f3ddd0] bg-white px-4 py-3 text-sm text-slate-500 shadow-[0_14px_30px_rgba(228,145,101,0.07)]">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff0e4] text-[#d97349]">
                        S
                      </span>
                      <span className="truncate">Search tasks, deadlines, peers, or insights</span>
                    </div>
                  </div>
                </div>

                <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#f3ddd0] bg-white px-4 py-3 shadow-[0_14px_32px_rgba(228,145,101,0.07)] sm:w-auto">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[linear-gradient(135deg,#ffd9bf,#f7c19f)] text-sm font-semibold text-[#7d4f3a]">
                      {user?.email?.slice(0, 1).toUpperCase() ?? "G"}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {user?.email?.split("@")[0] ?? "Guest mode"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {user ? `${role} account` : "Public preview"}
                      </p>
                    </div>
                  </div>

                  {user ? (
                    <button
                      onClick={() => {
                        clearOnboardingStatusCache(user.id);
                        void fetch("/api/auth/sync", { method: "DELETE" });
                        void getSupabaseClient().auth.signOut();
                      }}
                      className="inline-flex items-center justify-center rounded-full bg-[#e68458] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_14px_28px_rgba(214,121,73,0.22)]"
                    >
                      Sign out
                    </button>
                  ) : (
                    <Link
                      href="/auth/signin"
                      className="inline-flex items-center justify-center rounded-full bg-[#e68458] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_14px_28px_rgba(214,121,73,0.22)]"
                    >
                      Sign in
                    </Link>
                  )}
                </div>
              </div>
            </header>

            <main className="w-full px-4 py-5 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
              {children}
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}

