import { createClient, type User } from "@supabase/supabase-js";

import type { AuthContext } from "@/lib/db";
import { getOrCreateProfile, type OnboardingProfile } from "@/lib/profile";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export class AuthError extends Error {
  status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export class OnboardingRequiredError extends AuthError {
  redirectTo: string;

  constructor(message = "Complete onboarding to continue.") {
    super(message, 403);
    this.redirectTo = "/onboarding";
  }
}

let cachedAdminClient: ReturnType<typeof createClient> | null = null;

function getAdminClient() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new AuthError(
      "Supabase auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
      500,
    );
  }

  if (!cachedAdminClient) {
    cachedAdminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return cachedAdminClient;
}

function tokenFromRequest(request: Request): string | null {
  const header = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!header) {
    return null;
  }

  const [scheme, token] = header.split(" ");
  if (!scheme || !token || scheme.toLowerCase() !== "bearer") {
    return null;
  }

  return token;
}

export async function requireAuth(
  request: Request,
): Promise<AuthContext & { user: User; accessToken: string }> {
  const token = tokenFromRequest(request);
  if (!token) {
    throw new AuthError("Missing access token.", 401);
  }

  const supabase = getAdminClient();
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    throw new AuthError("Invalid or expired session. Please sign in again.", 401);
  }

  return {
    userId: data.user.id,
    email: data.user.email ?? "",
    user: data.user,
    accessToken: token,
  };
}

export async function requireOnboardedAuth(
  request: Request,
): Promise<AuthContext & { user: User; profile: OnboardingProfile; accessToken: string }> {
  const auth = await requireAuth(request);
  const profile = await getOrCreateProfile(auth);

  if (profile.role === "admin") {
    throw new AuthError("Admin users should use the admin dashboard.", 403);
  }

  if (!profile.onboardingCompleted) {
    throw new OnboardingRequiredError();
  }

  return {
    ...auth,
    profile,
  };
}
