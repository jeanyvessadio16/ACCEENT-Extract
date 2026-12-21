import { connection } from "next/server";
import { z } from "zod";
import {
  applyOwnershipFilter,
  buildParticipantWhere,
  findDuplicateKeys,
} from "@/features/participants/filters";
import {
  createParticipantsBatchSchema,
  hasSessionData,
  participantInputSchema,
} from "@/features/participants/schemas";
import {
  handleApiError,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

const bulkDeleteSchema = z.object({
  confirm: z.enum(["VIDER", "SUPPRIMER"]),
});

const ALLOWED_PAGE_SIZES = new Set([10, 25, 50, 100]);

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

export async function GET(request: Request) {
  await connection();
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get("scope");
    const isTrash = searchParams.get("trash") === "true";
    const duplicatesOnly = searchParams.get("duplicatesOnly") === "true";

    const rawPageSize = parsePositiveInt(searchParams.get("pageSize"), 25);
    const pageSize = ALLOWED_PAGE_SIZES.has(rawPageSize) ? rawPageSize : 25;
    const requestedPage = parsePositiveInt(searchParams.get("page"), 1);

    const ownerScopeWhere = applyOwnershipFilter({}, auth.user, scopeParam);
    const where = applyOwnershipFilter(
      buildParticipantWhere(searchParams),
      auth.user,
      scopeParam
    );

    const activeWhere = applyOwnershipFilter(
      { deletedAt: null },
      auth.user,
      scopeParam
    );
    const trashWhere = applyOwnershipFilter(
      { deletedAt: { not: null } },
      auth.user,
      scopeParam
    );

    const { duplicatePhones, duplicateEmails } = await findDuplicateKeys(
      prisma,
      ownerScopeWhere
    );
    const dupPhoneList = Array.from(duplicatePhones);
    const dupEmailList = Array.from(duplicateEmails);
    const dupOrClauses = [
      ...(dupPhoneList.length > 0 ? [{ phone: { in: dupPhoneList } }] : []),
      ...(dupEmailList.length > 0 ? [{ email: { in: dupEmailList } }] : []),
    ];

    const hasDupFilterShortCircuit =
      duplicatesOnly && !isTrash && dupOrClauses.length === 0;

    if (duplicatesOnly && !isTrash && dupOrClauses.length > 0) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
        { OR: dupOrClauses },
      ];
    }

    const [
      totalFiltered,
      activeCount,
      trashCount,
      femaleCount,
      maleCount,
      consentCount,
      signedCount,
      duplicateCount,
    ] = await Promise.all([
      hasDupFilterShortCircuit
        ? Promise.resolve(0)
        : prisma.participant.count({ where }),
      prisma.participant.count({ where: activeWhere }),
      prisma.participant.count({ where: trashWhere }),
      prisma.participant.count({ where: { ...activeWhere, gender: "FEMALE" } }),
      prisma.participant.count({ where: { ...activeWhere, gender: "MALE" } }),
      prisma.participant.count({
        where: { ...activeWhere, consentGiven: true },
      }),
      prisma.participant.count({ where: { ...activeWhere, hasSigned: true } }),
      dupOrClauses.length === 0
        ? Promise.resolve(0)
        : prisma.participant.count({
            where: { ...activeWhere, OR: dupOrClauses },
          }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(requestedPage, totalPages);

    const rawParticipants = hasDupFilterShortCircuit
      ? []
      : await prisma.participant.findMany({
          where,
          orderBy: isTrash ? { deletedAt: "desc" } : { createdAt: "desc" },
          skip: (safePage - 1) * pageSize,
          take: pageSize,
          include: {
            session: {
              select: {
                id: true,
                programName: true,
                partnerOrg: true,
                activity: true,
                sessionDate: true,
                location: true,
              },
            },
            ...(auth.user.role === "ADMIN"
              ? {
                  user: {
                    select: {
                      id: true,
                      firstName: true,
                      lastName: true,
                      email: true,
                    },
                  },
                }
              : {}),
          },
        });

    const participants = rawParticipants.map((p) => {
      if (isTrash) return p;
      const duplicateReasons: Array<"phone" | "email"> = [];
      if (p.phone && duplicatePhones.has(p.phone)) {
        duplicateReasons.push("phone");
      }
      if (p.email && duplicateEmails.has(p.email)) {
        duplicateReasons.push("email");
      }
      return duplicateReasons.length > 0 ? { ...p, duplicateReasons } : p;
    });

    return Response.json({
      participants,
      activeCount,
      trashCount,
      duplicateCount,
      stats: {
        femaleCount,
        maleCount,
        consentCount,
        signedCount,
      },
      pagination: {
        page: safePage,
        pageSize,
        total: totalFiltered,
        totalPages,
      },
    });
  } catch (error) {
    return handleApiError(
      "GET /api/participants",
      error,
      "Impossible de charger les participants."
    );
  }
}

async function resolveAccessibleSessionId(
  sessionId: string | null | undefined,
  user: { id: string; role: "ADMIN" | "AUTHOR" }
): Promise<{ sessionId: string | null } | { response: Response }> {
  if (!sessionId) return { sessionId: null };
  const session = await prisma.attendanceSession.findFirst({
    where:
      user.role === "ADMIN"
        ? { id: sessionId }
        : { id: sessionId, userId: user.id },
    select: { id: true },
  });
  if (!session) {
    return {
      response: Response.json(
        { error: "Session ou fiche introuvable." },
        { status: 404 }
      ),
    };
  }
  return { sessionId: session.id };
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const body = await readJsonBody(request);

    if (
      typeof body === "object" &&
      body !== null &&
      "participants" in body
    ) {
      const parsed = createParticipantsBatchSchema.safeParse(body);
      if (!parsed.success) {
        return validationErrorResponse(parsed.error);
      }

      let createdSession: {
        id: string;
        programName: string | null;
        partnerOrg: string | null;
        activity: string | null;
        sessionDate: string | null;
        location: string | null;
      } | null = null;
      let targetSessionId: string | null = null;

      if (parsed.data.session && hasSessionData(parsed.data.session)) {
        createdSession = await prisma.attendanceSession.create({
          data: {
            ...parsed.data.session,
            userId: auth.user.id,
          },
          select: {
            id: true,
            programName: true,
            partnerOrg: true,
            activity: true,
            sessionDate: true,
            location: true,
          },
        });
        targetSessionId = createdSession.id;
      } else if (parsed.data.sessionId) {
        const resolved = await resolveAccessibleSessionId(
          parsed.data.sessionId,
          auth.user
        );
        if ("response" in resolved) return resolved.response;
        targetSessionId = resolved.sessionId;
      }

      const created = await prisma.participant.createManyAndReturn({
        data: parsed.data.participants.map((p) => ({
          ...p,
          userId: auth.user.id,
          sessionId: targetSessionId ?? p.sessionId ?? null,
        })),
      });

      return Response.json(
        { participants: created, count: created.length, session: createdSession },
        { status: 201 }
      );
    }

    const parsed = participantInputSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const resolved = await resolveAccessibleSessionId(
      parsed.data.sessionId,
      auth.user
    );
    if ("response" in resolved) return resolved.response;

    const participant = await prisma.participant.create({
      data: {
        ...parsed.data,
        sessionId: resolved.sessionId,
        userId: auth.user.id,
      },
    });

    return Response.json({ participant }, { status: 201 });
  } catch (error) {
    return handleApiError(
      "POST /api/participants",
      error,
      "Impossible d'enregistrer les participants."
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const body = await readJsonBody(request);

    const parsed = bulkDeleteSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        {
          error:
            "Confirmation invalide. Tapez VIDER pour vider la corbeille ou SUPPRIMER pour supprimer les participants.",
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get("scope");

    if (parsed.data.confirm === "SUPPRIMER") {
      if (auth.user.role !== "ADMIN") {
        return Response.json(
          { error: "Accès réservé aux administrateurs." },
          { status: 403 }
        );
      }

      const { count } = await prisma.participant.updateMany({
        where: { deletedAt: null, userId: auth.user.id },
        data: { deletedAt: new Date() },
      });

      return Response.json({ ok: true, deletedCount: count, softDeleted: true });
    }

    const where = applyOwnershipFilter(
      { deletedAt: { not: null } },
      auth.user,
      scopeParam
    );

    const { count } = await prisma.participant.deleteMany({ where });

    return Response.json({ ok: true, deletedCount: count });
  } catch (error) {
    return handleApiError(
      "DELETE /api/participants",
      error,
      "Impossible de supprimer les participants."
    );
  }
}
