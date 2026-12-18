import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

const uuidSchema = z.uuid("Identifiant participant invalide");

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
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

    const where: Prisma.ParticipantWhereUniqueInput =
      auth.user.role === "ADMIN"
        ? { id: idCheck.data, deletedAt: { not: null } }
        : { id: idCheck.data, userId: auth.user.id, deletedAt: { not: null } };

    const participant = await prisma.participant.update({
      where,
      data: { deletedAt: null },
    });

    return Response.json({ participant });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return Response.json(
        { error: "Participant introuvable dans la corbeille." },
        { status: 404 }
      );
    }
    console.error("[POST /api/participants/[id]/restore]", error);
    return Response.json(
      { error: "Impossible de restaurer le participant." },
      { status: 500 }
    );
  }
}
