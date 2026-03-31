import { redirect } from "next/navigation";

import { dbQuery } from "@/lib/db";
import {
  createServerSupabaseForToken,
  getServerSessionUser,
} from "@/lib/supabase/server";

export type AppRole = "student" | "admin" | "moderator";

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function getRoleForUser(
  supabase: ReturnType<typeof createServerSupabaseForToken>,
  userId: string,
): Promise<AppRole | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  if (!error && data) {
    const role = String(data.role ?? "student") as AppRole;
    return role;
  }

  // Fallback for environments where PostgREST auth header propagation is inconsistent.
  const result = await dbQuery<{ role: string }>(
    `SELECT role FROM profiles WHERE id = $1::uuid LIMIT 1`,
    [userId],
  );

  const fallbackRole = result.rows[0]?.role;
  if (!fallbackRole) {
    return null;
  }

  return (fallbackRole === "admin" || fallbackRole === "moderator"
    ? fallbackRole
    : "student") as AppRole;
}

export async function requireAdminPageSession() {
  const { user, accessToken } = await getServerSessionUser();

  if (!user || !accessToken) {
    redirect("/auth/signin");
  }

  const supabase = createServerSupabaseForToken(accessToken);
  const role = await getRoleForUser(supabase, user.id);

  if (role !== "admin") {
    redirect("/dashboard");
  }

  return { supabase, user, role };
}

export async function requireAdminApiSession() {
  const { user, accessToken } = await getServerSessionUser();

  if (!user || !accessToken) {
    throw new AdminApiError("Unauthorized", 401);
  }

  const supabase = createServerSupabaseForToken(accessToken);
  const role = await getRoleForUser(supabase, user.id);

  if (role !== "admin") {
    throw new AdminApiError("Forbidden", 403);
  }

  return { supabase, user, role };
}
