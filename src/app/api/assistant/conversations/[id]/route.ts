import { connection } from "next/server";
import {
  type IdRouteContext,
  handleApiError,
  parseUuidParam,
} from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

export async function GET(_request: Request, context: IdRouteContext) {
  await connection();
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idResult = parseUuidParam(id, "conversation");
    if ("response" in idResult) return idResult.response;

    const conversation = await prisma.assistantConversation.findFirst({
      where: { id: idResult.id, userId: auth.user.id },
      select: {
        id: true,
        title: true,
        scope: true,
        createdAt: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            role: true,
            content: true,
            isVoice: true,
            createdAt: true,
          },
        },
      },
    });

    if (!conversation) {
      return Response.json(
        { error: "Conversation introuvable." },
        { status: 404 }
      );
    }

    return Response.json({
      conversation: {
        id: conversation.id,
        title: conversation.title,
        scope: conversation.scope === "mine" ? "mine" : "all",
        createdAt: conversation.createdAt.toISOString(),
        updatedAt: conversation.updatedAt.toISOString(),
        messages: conversation.messages.map((m) => ({
          id: m.id,
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content,
          isVoice: m.isVoice,
          createdAt: m.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    return handleApiError(
      "GET /api/assistant/conversations/[id]",
      error,
      "Impossible de charger cette conversation."
    );
  }
}

export async function DELETE(_request: Request, context: IdRouteContext) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { id } = await context.params;
    const idResult = parseUuidParam(id, "conversation");
    if ("response" in idResult) return idResult.response;

    const { count } = await prisma.assistantConversation.deleteMany({
      where: { id: idResult.id, userId: auth.user.id },
    });

    if (count === 0) {
      return Response.json(
        { error: "Conversation introuvable." },
        { status: 404 }
      );
    }

    return Response.json({ ok: true });
  } catch (error) {
    return handleApiError(
      "DELETE /api/assistant/conversations/[id]",
      error,
      "Impossible de supprimer cette conversation."
    );
  }
}
