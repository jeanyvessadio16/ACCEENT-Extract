import { connection } from "next/server";
import { buildParticipantWhere } from "@/lib/participant-filters";
import { prisma } from "@/lib/prisma";
import { requireAuthResponse } from "@/lib/supabase/auth";
import {
  createParticipantsBatchSchema,
  participantInputSchema,
} from "@/lib/schemas/participant";

export async function GET(request: Request) {
  await connection();
  const unauthorized = await requireAuthResponse();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const where = buildParticipantWhere(searchParams);

    const participants = await prisma.participant.findMany({
      where,
      orderBy: { createdAt: "desc" },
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
  const unauthorized = await requireAuthResponse();
  if (unauthorized) return unauthorized;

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
        data: parsed.data.participants,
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
      data: parsed.data,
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
