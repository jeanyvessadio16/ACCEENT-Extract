/**
 * Returns the public Supabase URL and Publishable key.
 * Falls back to unprefixed server env vars on the server when NEXT_PUBLIC_* vars are not set.
 */
export function getSupabasePublicConfig(): {
  url: string;
  publishableKey: string;
} {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    (typeof window === "undefined" ? process.env.SUPABASE_URL : undefined);

  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    (typeof window === "undefined"
      ? process.env.SUPABASE_PUBLISHABLE_KEY
      : undefined);

  if (!url || !publishableKey) {
    throw new Error(
      "Configuration Supabase manquante : définissez NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  return { url, publishableKey };
}

/**
 * Ensures redirect paths stay relative to this app and cannot trigger open redirects.
 */
export function sanitizeNextPath(
  raw: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return fallback;
  }
  return trimmed;
}

export function formatUserDisplayName(user: {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}): string | null {
  const name = [user.firstName, user.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return name || user.email || null;
}
