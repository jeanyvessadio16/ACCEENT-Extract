import { z } from "zod";
import {
  type IdRouteContext,
  isPrismaNotFound,
  parseUuidParam,
  readJsonBody,
} from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { deleteUserCompletely } from "@/lib/supabase/admin";
import { requireAuth } from "@/lib/supabase/auth";

const patchRoleSchema = z.object({
  role: z.enum(["ADMIN", "AUTHOR"]),
});

export async function PATCH(request: Request, context: IdRouteContext) {
  const auth = await requireAuth(["ADMIN"]);
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idResult = parseUuidParam(id, "utilisateur");
    if ("response" in idResult) return idResult.response;

    const body = await readJsonBody(request);
    const parsed = patchRoleSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Rôle invalide. Utilisez ADMIN ou AUTHOR." },
        { status: 400 }
      );
    }

    if (idResult.id === auth.user.id && parsed.data.role !== "ADMIN") {
      return Response.json(
        {
          error:
            "Vous ne pouvez pas retirer votre propre rôle administrateur.",
        },
        { status: 400 }
      );
    }

    const user = await prisma.user.update({
      where: { id: idResult.id },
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
    if (isPrismaNotFound(error)) {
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

export async function DELETE(_request: Request, context: IdRouteContext) {
  const auth = await requireAuth(["ADMIN"]);
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idResult = parseUuidParam(id, "utilisateur");
    if ("response" in idResult) return idResult.response;

    if (idResult.id === auth.user.id) {
      return Response.json(
        { error: "Vous ne pouvez pas supprimer votre propre compte." },
        { status: 400 }
      );
    }

    const exists = await prisma.user.findUnique({
      where: { id: idResult.id },
      select: { id: true },
    });

    if (!exists) {
      return Response.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }

    await deleteUserCompletely(idResult.id);

    return Response.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/admin/users/[id]]", error);
    return Response.json(
      { error: "Impossible de supprimer l'utilisateur." },
      { status: 500 }
    );
  }
}
