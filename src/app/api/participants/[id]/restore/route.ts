import type { Prisma } from "@/generated/prisma/client";
import {
  type IdRouteContext,
  isPrismaNotFound,
  parseUuidParam,
} from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

export async function POST(_request: Request, context: IdRouteContext) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idResult = parseUuidParam(id, "participant");
    if ("response" in idResult) return idResult.response;

    const where: Prisma.ParticipantWhereUniqueInput =
      auth.user.role === "ADMIN"
        ? { id: idResult.id, deletedAt: { not: null } }
        : { id: idResult.id, userId: auth.user.id, deletedAt: { not: null } };

    const participant = await prisma.participant.update({
      where,
      data: { deletedAt: null },
    });

    return Response.json({ participant });
  } catch (error) {
    if (isPrismaNotFound(error)) {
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
