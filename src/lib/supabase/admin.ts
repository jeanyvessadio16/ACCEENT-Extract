import { createClient } from "@supabase/supabase-js";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Server-only Supabase Admin client using `SUPABASE_SECRET_KEY`.
 * Never import this file from Client Components.
 */
export function createAdminClient() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error(
      "Configuration Supabase Admin manquante : définissez SUPABASE_URL et SUPABASE_SECRET_KEY dans .env.local."
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Removes a user from Supabase Auth first, then deletes their `User` row in PostgreSQL.
 * Participant rows owned by the user are preserved (`onDelete: SetNull`).
 */
export async function deleteUserCompletely(userId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(userId);

  if (
    error &&
    error.status !== 404 &&
    !error.message.toLowerCase().includes("user not found")
  ) {
    throw new Error(
      `Échec de suppression Supabase Auth : ${error.message}`
    );
  }

  try {
    await prisma.user.delete({ where: { id: userId } });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return;
    }
    throw error;
  }
}
