import { connection } from "next/server";
import { z } from "zod";
import {
  applyOwnershipFilter,
  buildParticipantWhere,
} from "@/lib/participant-filters";
import { prisma } from "@/lib/prisma";
import {
  createParticipantsBatchSchema,
  participantInputSchema,
} from "@/lib/schemas/participant";
import { requireAuth } from "@/lib/supabase/auth";

const emptyTrashSchema = z.object({
  confirm: z.literal("VIDER"),
});

export async function GET(request: Request) {
  await connection();
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get("scope");
    const isTrash = searchParams.get("trash") === "true";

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

    const [participants, activeCount, trashCount] = await Promise.all([
      prisma.participant.findMany({
        where,
        orderBy: isTrash ? { deletedAt: "desc" } : { createdAt: "desc" },
        include:
          auth.user.role === "ADMIN"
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
            : undefined,
      }),
      prisma.participant.count({ where: activeWhere }),
      prisma.participant.count({ where: trashWhere }),
    ]);

    return Response.json({ participants, activeCount, trashCount });
  } catch (error) {
    console.error("[GET /api/participants]", error);
    return Response.json(
      { error: "Impossible de charger les participants." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const body: unknown = await request.json();

    if (
      typeof body === "object" &&
      body !== null &&
      "participants" in body
    ) {
      const parsed = createParticipantsBatchSchema.safeParse(body);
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

      const created = await prisma.participant.createManyAndReturn({
        data: parsed.data.participants.map((p) => ({
          ...p,
          userId: auth.user.id,
        })),
      });

      return Response.json(
        { participants: created, count: created.length },
        { status: 201 }
      );
    }

    const parsed = participantInputSchema.safeParse(body);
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

    const participant = await prisma.participant.create({
      data: {
        ...parsed.data,
        userId: auth.user.id,
      },
    });

    return Response.json({ participant }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/participants]", error);
    return Response.json(
      { error: "Impossible d'enregistrer les participants." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      body = null;
    }

    const parsed = emptyTrashSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Confirmation invalide. Tapez VIDER pour confirmer." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const where = applyOwnershipFilter(
      { deletedAt: { not: null } },
      auth.user,
      searchParams.get("scope")
    );

    const { count } = await prisma.participant.deleteMany({ where });

    return Response.json({ ok: true, deletedCount: count });
  } catch (error) {
    console.error("[DELETE /api/participants]", error);
    return Response.json(
      { error: "Impossible de vider la corbeille." },
      { status: 500 }
    );
  }
}
