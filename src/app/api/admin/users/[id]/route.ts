import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteUserCompletely } from "@/lib/supabase/admin";
import { requireAuth } from "@/lib/supabase/auth";

const uuidSchema = z.uuid("Identifiant utilisateur invalide");
const patchRoleSchema = z.object({
  role: z.enum(["ADMIN", "AUTHOR"]),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth(["ADMIN"]);
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return Response.json(
        { error: "Identifiant utilisateur invalide." },
        { status: 400 }
      );
    }

    const body: unknown = await request.json();
    const parsed = patchRoleSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Rôle invalide. Utilisez ADMIN ou AUTHOR." },
        { status: 400 }
      );
    }

    if (idCheck.data === auth.user.id && parsed.data.role !== "ADMIN") {
      return Response.json(
        {
          error:
            "Vous ne pouvez pas retirer votre propre rôle administrateur.",
        },
        { status: 400 }
      );
    }

    const user = await prisma.user.update({
      where: { id: idCheck.data },
      data: { role: parsed.data.role },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        createdAt: true,
      },
    });

    return Response.json({ user });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return Response.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }
    console.error("[PATCH /api/admin/users/[id]]", error);
    return Response.json(
      { error: "Impossible de modifier le rôle de l'utilisateur." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireAuth(["ADMIN"]);
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return Response.json(
        { error: "Identifiant utilisateur invalide." },
        { status: 400 }
      );
    }

    if (idCheck.data === auth.user.id) {
      return Response.json(
        { error: "Vous ne pouvez pas supprimer votre propre compte." },
        { status: 400 }
      );
    }

    const exists = await prisma.user.findUnique({
      where: { id: idCheck.data },
      select: { id: true },
    });

    if (!exists) {
      return Response.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }

    await deleteUserCompletely(idCheck.data);

    return Response.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/admin/users/[id]]", error);
    return Response.json(
      { error: "Impossible de supprimer l'utilisateur." },
      { status: 500 }
    );
  }
}
