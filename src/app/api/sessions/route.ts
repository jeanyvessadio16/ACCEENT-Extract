import { connection } from "next/server";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

export async function GET(request: Request) {
  await connection();
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get("scope");
    const where =
      auth.user.role === "AUTHOR" || scopeParam === "mine"
        ? { userId: auth.user.id }
        : {};

    const rows = await prisma.attendanceSession.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        programName: true,
        partnerOrg: true,
        activity: true,
        sessionDate: true,
        location: true,
        createdAt: true,
        _count: {
          select: {
            participants: {
              where: { deletedAt: null },
            },
          },
        },
      },
    });

    const sessions = rows.map((row) => ({
      id: row.id,
      programName: row.programName,
      partnerOrg: row.partnerOrg,
      activity: row.activity,
      sessionDate: row.sessionDate,
      location: row.location,
      createdAt: row.createdAt.toISOString(),
      participantCount: row._count.participants,
    }));

    return Response.json({ sessions });
  } catch (error) {
    return handleApiError(
      "GET /api/sessions",
      error,
      "Impossible de charger les sessions."
    );
  }
}
