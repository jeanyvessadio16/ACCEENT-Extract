import { createClient } from "@/lib/supabase/server";

export interface AuthUser {
  id: string;
  email: string | null;
}

/**
 * Verifies the active Supabase JWT on the server via `getClaims()`.
 * Returns `null` when unauthenticated or when verification fails.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims || typeof data.claims.sub !== "string") {
    return null;
  }

  return {
    id: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : null,
  };
}

/**
 * Defense-in-depth guard for API Route Handlers. Returns a 401 Response if unauthenticated.
 */
export async function requireAuthResponse(): Promise<Response | null> {
  const user = await getAuthUser();
  if (!user) {
    return Response.json(
      { error: "Authentification requise." },
      { status: 401 }
    );
  }
  return null;
}
