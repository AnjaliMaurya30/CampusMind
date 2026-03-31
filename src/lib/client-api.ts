import { getSupabaseClient } from "@/lib/supabase-client";

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = getSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const token = session?.access_token;
  if (!token) {
    throw new Error("Please sign in to continue.");
  }

  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function apiGet<T>(path: string): Promise<T> {
  return apiGetWithOptions<T>(path, { auth: true });
}

export async function apiGetWithOptions<T>(
  path: string,
  options: { auth?: boolean } = {},
): Promise<T> {
  const headers = options.auth === false ? {} : await authHeaders();

  const response = await fetch(path, {
    cache: "no-store",
    headers,
  });

  const payload = (await response.json()) as T & { error?: string };

  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed: ${path}`);
  }

  return payload;
}

export async function apiSend<T>(
  path: string,
  method: "POST" | "PATCH",
  body: unknown,
  options: { auth?: boolean } = {},
): Promise<T> {
  const auth = options.auth ?? true;
  const headers = auth ? await authHeaders() : {};

  const response = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as T & { error?: string };

  if (!response.ok) {
    throw new Error(payload.error ?? "Request failed");
  }

  return payload;
}
