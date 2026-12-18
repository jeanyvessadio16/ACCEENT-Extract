import { connection } from "next/server";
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

export async function GET(request: Request) {
  await connection();
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const where = applyOwnershipFilter(
      buildParticipantWhere(searchParams),
      auth.user,
      searchParams.get("scope")
    );

    const participants = await prisma.participant.findMany({
      where,
      orderBy: { createdAt: "desc" },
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
    });

    return Response.json({ participants });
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
