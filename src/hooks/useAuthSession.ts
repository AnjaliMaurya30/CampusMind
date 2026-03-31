"use client";

import type { Session, User } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";

import { getSupabaseClient } from "@/lib/supabase-client";

export function useAuthSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const syncedTokenRef = useRef<string | null>(null);

  const syncServerCookie = useCallback(async (token: string | null) => {
    if (syncedTokenRef.current === token) {
      return;
    }

    syncedTokenRef.current = token;

    if (token) {
      await fetch("/api/auth/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken: token }),
      });
      return;
    }

    await fetch("/api/auth/sync", { method: "DELETE" });
  }, []);

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | null = null;

    let supabase;
    try {
      supabase = getSupabaseClient();
    } catch {
      setReady(true);
      return () => undefined;
    }

    const bootstrap = async () => {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (!mounted) {
        return;
      }

      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      void syncServerCookie(currentSession?.access_token ?? null);
      setReady(true);
    };

    void bootstrap();

    const listener = supabase.auth.onAuthStateChange((_event, updatedSession) => {
      if (!mounted) {
        return;
      }

      setSession(updatedSession);
      setUser(updatedSession?.user ?? null);
      void syncServerCookie(updatedSession?.access_token ?? null);
    });
    subscription = listener.data.subscription;

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [syncServerCookie]);

  return {
    session,
    user,
    ready,
  };
}
