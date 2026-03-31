"use client";

import { getSupabaseClient } from "@/lib/supabase-client";

export function AdminSignOutButton() {
  return (
    <button
      onClick={() => {
        void fetch("/api/auth/sync", { method: "DELETE" });
        void getSupabaseClient().auth.signOut();
      }}
      className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
    >
      Sign out
    </button>
  );
}
