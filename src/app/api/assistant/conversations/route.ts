import { connection } from "next/server";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

export async function GET() {
  await connection();
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const rows = await prisma.assistantConversation.findMany({
      where: { userId: auth.user.id },
      orderBy: { updatedAt: "desc" },
      take: 30,
      select: {
        id: true,
        title: true,
        scope: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { messages: true },
        },
      },
    });

    const conversations = rows.map((row) => ({
      id: row.id,
      title: row.title,
      scope: row.scope === "mine" ? "mine" : "all",
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      messageCount: row._count.messages,
    }));

    return Response.json({ conversations });
  } catch (error) {
    return handleApiError(
      "GET /api/assistant/conversations",
      error,
      "Impossible de charger l'historique des conversations."
    );
  }
}
