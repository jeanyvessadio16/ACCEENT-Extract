import { participantPatchSchema } from "@/features/participants/schemas";
import type { Prisma } from "@/generated/prisma/client";
import {
  type IdRouteContext,
  handleApiError,
  isPrismaNotFound,
  parseUuidParam,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

export async function PATCH(request: Request, context: IdRouteContext) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idResult = parseUuidParam(id, "participant");
    if ("response" in idResult) return idResult.response;

    const body = await readJsonBody(request);
    const parsed = participantPatchSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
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

    if (typeof data.sessionId === "string" && data.sessionId.length > 0) {
      const session = await prisma.attendanceSession.findFirst({
        where:
          auth.user.role === "ADMIN"
            ? { id: data.sessionId }
            : { id: data.sessionId, userId: auth.user.id },
        select: { id: true },
      });
      if (!session) {
        return Response.json(
          { error: "Session ou fiche introuvable." },
          { status: 404 }
        );
      }
    }

    const where: Prisma.ParticipantWhereUniqueInput =
      auth.user.role === "ADMIN"
        ? { id: idResult.id, deletedAt: null }
        : { id: idResult.id, userId: auth.user.id, deletedAt: null };

    const participant = await prisma.participant.update({
      where,
      data,
    });

    return Response.json({ participant });
  } catch (error) {
    if (isPrismaNotFound(error)) {
      return Response.json(
        { error: "Participant introuvable." },
        { status: 404 }
      );
    }
    return handleApiError(
      "PATCH /api/participants/[id]",
      error,
      "Impossible de modifier le participant."
    );
  }
}

export async function DELETE(request: Request, context: IdRouteContext) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idResult = parseUuidParam(id, "participant");
    if ("response" in idResult) return idResult.response;

    const permanent =
      new URL(request.url).searchParams.get("permanent") === "true";

    const ownerFilter =
      auth.user.role === "ADMIN"
        ? { id: idResult.id }
        : { id: idResult.id, userId: auth.user.id };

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
    if (isPrismaNotFound(error)) {
      return Response.json(
        { error: "Participant introuvable." },
        { status: 404 }
      );
    }
    return handleApiError(
      "DELETE /api/participants/[id]",
      error,
      "Impossible de supprimer le participant."
    );
  }
}
