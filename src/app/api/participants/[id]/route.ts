import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { participantPatchSchema } from "@/lib/schemas/participant";
import { requireAuth } from "@/lib/supabase/auth";

const uuidSchema = z.uuid("Identifiant participant invalide");

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return Response.json(
        { error: "Identifiant participant invalide." },
        { status: 400 }
      );
    }

    const body: unknown = await request.json();
    const parsed = participantPatchSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        {
          error: "Données invalides",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    // Omit undefined fields so partial PATCH payloads never overwrite existing columns.
    const data = Object.fromEntries(
      Object.entries(parsed.data).filter(([, value]) => value !== undefined)
    );

    if (Object.keys(data).length === 0) {
      return Response.json(
        { error: "Aucun champ à mettre à jour." },
        { status: 400 }
      );
    }

    const where: Prisma.ParticipantWhereUniqueInput =
      auth.user.role === "ADMIN"
        ? { id: idCheck.data, deletedAt: null }
        : { id: idCheck.data, userId: auth.user.id, deletedAt: null };

    const participant = await prisma.participant.update({
      where,
      data,
    });

    return Response.json({ participant });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return Response.json(
        { error: "Participant introuvable." },
        { status: 404 }
      );
    }
    console.error("[PATCH /api/participants/[id]]", error);
    return Response.json(
      { error: "Impossible de modifier le participant." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return Response.json(
        { error: "Identifiant participant invalide." },
        { status: 400 }
      );
    }

    const permanent =
      new URL(request.url).searchParams.get("permanent") === "true";

    const ownerFilter =
      auth.user.role === "ADMIN"
        ? { id: idCheck.data }
        : { id: idCheck.data, userId: auth.user.id };

    if (permanent) {
      await prisma.participant.delete({
        where: { ...ownerFilter, deletedAt: { not: null } },
      });
      return Response.json({ ok: true, permanent: true });
    }

    await prisma.participant.update({
      where: { ...ownerFilter, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    return Response.json({ ok: true, softDeleted: true });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return Response.json(
        { error: "Participant introuvable." },
        { status: 404 }
      );
    }
    console.error("[DELETE /api/participants/[id]]", error);
    return Response.json(
      { error: "Impossible de supprimer le participant." },
      { status: 500 }
    );
  }
}
