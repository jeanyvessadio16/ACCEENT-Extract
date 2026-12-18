import { io } from "next/cache";
import { Prisma, type Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export interface AuthUser {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
}

export interface AppUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: Role;
}

function readOptionalMetadataString(
  claims: Record<string, unknown>,
  key: string
): string | null {
  const meta = claims.user_metadata;
  if (typeof meta !== "object" || meta === null) return null;
  const raw = (meta as Record<string, unknown>)[key];
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Verifies the active Supabase JWT on the server via `getClaims()`.
 * Returns `null` when unauthenticated or when verification fails.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  // With Cache Components + Partial Prefetching, cookies() can resolve during
  // runtime prerendering before getClaims() calls Date.now() to check JWT expiry.
  await io();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims || typeof data.claims.sub !== "string") {
    return null;
  }

  const claims = data.claims as Record<string, unknown>;
  return {
    id: data.claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    firstName: readOptionalMetadataString(claims, "first_name"),
    lastName: readOptionalMetadataString(claims, "last_name"),
  };
}

/**
 * Verifies the Supabase session and ensures a corresponding `User` row exists in PostgreSQL.
 * The very first user provisioned receives `ADMIN`; subsequent users receive `AUTHOR`.
 * Role authorization is always read from PostgreSQL, never from `user_metadata`.
 */
export async function getAppUser(): Promise<AppUser | null> {
  const authUser = await getAuthUser();
  if (!authUser || !authUser.email) {
    return null;
  }

  const selectFields = {
    id: true,
    email: true,
    firstName: true,
    lastName: true,
    role: true,
  } as const;

  const existing = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: selectFields,
  });

  if (existing) {
    const emailChanged = existing.email !== authUser.email;
    const shouldPopulateFirst =
      existing.firstName === null && authUser.firstName !== null;
    const shouldPopulateLast =
      existing.lastName === null && authUser.lastName !== null;

    if (emailChanged || shouldPopulateFirst || shouldPopulateLast) {
      return prisma.user.update({
        where: { id: existing.id },
        data: {
          ...(emailChanged ? { email: authUser.email } : {}),
          ...(shouldPopulateFirst ? { firstName: authUser.firstName } : {}),
          ...(shouldPopulateLast ? { lastName: authUser.lastName } : {}),
        },
        select: selectFields,
      });
    }

    return existing;
  }

  // Confirm with Supabase Auth server before provisioning a new row so a deleted
  // user holding a still-unexpired JWT cannot re-create their `users` record.
  const supabase = await createClient();
  const { data: liveData, error: liveError } = await supabase.auth.getUser();
  if (liveError || !liveData.user || liveData.user.id !== authUser.id) {
    return null;
  }

  const existingCount = await prisma.user.count();
  const assignedRole: Role = existingCount === 0 ? "ADMIN" : "AUTHOR";

  try {
    const created = await prisma.user.create({
      data: {
        id: authUser.id,
        email: authUser.email,
        firstName: authUser.firstName,
        lastName: authUser.lastName,
        role: assignedRole,
      },
      select: selectFields,
    });

    if (assignedRole === "ADMIN") {
      await prisma.participant.updateMany({
        where: { userId: null },
        data: { userId: created.id },
      });
    }

    return created;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return prisma.user.findUnique({
        where: { id: authUser.id },
        select: selectFields,
      });
    }
    throw error;
  }
}

/**
 * Defense-in-depth guard for Route Handlers.
 * Returns `{ user }` when authenticated (and authorized for `allowedRoles`),
 * or `{ response }` with HTTP 401/403.
 */
export async function requireAuth(
  allowedRoles?: readonly Role[]
): Promise<{ user: AppUser } | { response: Response }> {
  let user: AppUser | null;
  try {
    user = await getAppUser();
  } catch (error) {
    console.error("[requireAuth]", error);
    return {
      response: Response.json(
        {
          error:
            "Service d'authentification ou base de données temporairement indisponible.",
        },
        { status: 503 }
      ),
    };
  }

  if (!user) {
    return {
      response: Response.json(
        { error: "Authentification requise." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      response: Response.json(
        { error: "Accès refusé : rôle insuffisant." },
        { status: 403 }
      ),
    };
  }

  return { user };
}
