import { connection } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { deleteUserCompletely } from "@/lib/supabase/admin";
import { requireAuth } from "@/lib/supabase/auth";

const bulkDeleteSchema = z.object({
  confirm: z.literal("SUPPRIMER"),
});

export async function GET() {
  await connection();
  const auth = await requireAuth(["ADMIN"]);
  if ("response" in auth) return auth.response;

  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        createdAt: true,
      },
    });

    return Response.json({ users });
  } catch (error) {
    console.error("[GET /api/admin/users]", error);
    return Response.json(
      { error: "Impossible de charger les utilisateurs." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth(["ADMIN"]);
  if ("response" in auth) return auth.response;

  try {
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      body = null;
    }

    const parsed = bulkDeleteSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        {
          error:
            "Confirmation invalide. Tapez SUPPRIMER pour confirmer la suppression.",
        },
        { status: 400 }
      );
    }

    const targets = await prisma.user.findMany({
      where: { id: { not: auth.user.id } },
      select: { id: true },
    });

    let deletedCount = 0;
    let failedCount = 0;

    for (const target of targets) {
      try {
        await deleteUserCompletely(target.id);
        deletedCount += 1;
      } catch (err) {
        failedCount += 1;
        console.error("[DELETE /api/admin/users] target failed", target.id, err);
      }
    }

    if (failedCount > 0) {
      return Response.json(
        {
          error: `${deletedCount} utilisateur(s) supprimé(s), ${failedCount} échec(s).`,
          deletedCount,
          failedCount,
        },
        { status: 500 }
      );
    }

    return Response.json({ ok: true, deletedCount });
  } catch (error) {
    console.error("[DELETE /api/admin/users]", error);
    return Response.json(
      { error: "Impossible de supprimer les utilisateurs." },
      { status: 500 }
    );
  }
}
