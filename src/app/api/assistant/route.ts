import { z } from "zod";
import { buildAssistantContext } from "@/features/assistant/context";
import {
  assistantHistorySchema,
  assistantRequestSchema,
} from "@/features/assistant/schemas";
import {
  handleAiRouteError,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/api";
import {
  askGeminiAssistant,
  askGeminiAssistantWithAudio,
} from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { checkAndRecordAiRateLimit } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/supabase/auth";

const MAX_AUDIO_SIZE_BYTES = 4 * 1024 * 1024; // 4 Mo
const uuidSchema = z.uuid();

const ALLOWED_AUDIO_MIME_MAP: Record<string, string> = {
  "audio/webm": "audio/webm",
  "audio/ogg": "audio/ogg",
  "audio/mp4": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/aac": "audio/aac",
};

function normalizeAudioMimeType(rawType: string): string | null {
  const base = rawType.split(";")[0]?.trim().toLowerCase() ?? "";
  return ALLOWED_AUDIO_MIME_MAP[base] ?? null;
}

function buildConversationTitle(text: string, fallback: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned.length > 80 ? `${cleaned.slice(0, 77)}…` : cleaned;
}

async function ensureConversation(params: {
  userId: string;
  conversationId: string | null | undefined;
  titleSeed: string;
  fallbackTitle: string;
  scope: "all" | "mine";
}): Promise<
  | { id: string; title: string }
  | { response: Response }
> {
  if (params.conversationId) {
    const existing = await prisma.assistantConversation.findFirst({
      where: { id: params.conversationId, userId: params.userId },
      select: { id: true, title: true },
    });
    if (!existing) {
      return {
        response: Response.json(
          { error: "Conversation introuvable." },
          { status: 404 }
        ),
      };
    }
    return existing;
  }

  const created = await prisma.assistantConversation.create({
    data: {
      userId: params.userId,
      title: buildConversationTitle(params.titleSeed, params.fallbackTitle),
      scope: params.scope,
    },
    select: { id: true, title: true },
  });

  return created;
}

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const rate = await checkAndRecordAiRateLimit(auth.user.id, "assistant");
    if (!rate.allowed) return rate.response;

    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return Response.json(
          { error: "Requête audio invalide." },
          { status: 400 }
        );
      }

      const audio = formData.get("audio");

      if (!(audio instanceof File)) {
        return Response.json(
          { error: "Aucun fichier audio fourni." },
          { status: 400 }
        );
      }

      if (audio.size === 0 || audio.size > MAX_AUDIO_SIZE_BYTES) {
        return Response.json(
          { error: "Le message vocal doit faire entre 1 octet et 4 Mo." },
          { status: 400 }
        );
      }

      const mimeType = normalizeAudioMimeType(audio.type);
      if (!mimeType) {
        return Response.json(
          {
            error:
              "Format audio non pris en charge. Utilisez WebM, OGG, MP4, M4A, MP3, WAV ou AAC.",
          },
          { status: 400 }
        );
      }

      let history: Array<{ role: "user" | "assistant"; content: string }> = [];
      const rawMessages = formData.get("messages");
      if (typeof rawMessages === "string" && rawMessages.trim().length > 0) {
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawMessages);
        } catch {
          return Response.json(
            { error: "Historique de conversation invalide." },
            { status: 400 }
          );
        }
        const parsedHistory = assistantHistorySchema.safeParse(parsedJson);
        if (!parsedHistory.success) {
          return validationErrorResponse(
            parsedHistory.error,
            "Historique invalide."
          );
        }
        history = parsedHistory.data;
      }

      const rawConvId = formData.get("conversationId");
      let conversationId: string | null = null;
      if (typeof rawConvId === "string" && rawConvId.trim().length > 0) {
        const parsedConv = uuidSchema.safeParse(rawConvId.trim());
        if (!parsedConv.success) {
          return Response.json(
            { error: "Identifiant de conversation invalide." },
            { status: 400 }
          );
        }
        conversationId = parsedConv.data;
      }

      const rawScope = formData.get("scope");
      const effectiveScope: "all" | "mine" =
        auth.user.role === "ADMIN" && rawScope !== "mine" ? "all" : "mine";

      const { contextText, totalActive, includedCount } =
        await buildAssistantContext(auth.user, effectiveScope);

      const audioBuffer = Buffer.from(await audio.arrayBuffer());
      const { transcript, answer } = await askGeminiAssistantWithAudio(
        history,
        audioBuffer,
        mimeType,
        contextText
      );

      const conv = await ensureConversation({
        userId: auth.user.id,
        conversationId,
        titleSeed: transcript,
        fallbackTitle: "Question vocale",
        scope: effectiveScope,
      });
      if ("response" in conv) return conv.response;

      const userContent = transcript.trim() || "Message vocal";
      await prisma.assistantMessage.createMany({
        data: [
          {
            conversationId: conv.id,
            role: "user",
            content: userContent,
            isVoice: true,
          },
          {
            conversationId: conv.id,
            role: "assistant",
            content: answer,
            isVoice: false,
          },
        ],
      });
      await prisma.assistantConversation.update({
        where: { id: conv.id },
        data: { scope: effectiveScope },
      });

      return Response.json({
        transcript,
        answer,
        conversationId: conv.id,
        conversationTitle: conv.title,
        scope: effectiveScope,
        totalActive,
        includedCount,
      });
    }

    const body = await readJsonBody(request);
    const parsed = assistantRequestSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Requête invalide.");
    }

    const effectiveScope: "all" | "mine" =
      auth.user.role === "ADMIN" && parsed.data.scope !== "mine"
        ? "all"
        : "mine";

    const lastUserMessage = [...parsed.data.messages]
      .reverse()
      .find((m) => m.role === "user");

    const conv = await ensureConversation({
      userId: auth.user.id,
      conversationId: parsed.data.conversationId,
      titleSeed: lastUserMessage?.content ?? "",
      fallbackTitle: "Nouvelle discussion",
      scope: effectiveScope,
    });
    if ("response" in conv) return conv.response;

    const { contextText, totalActive, includedCount } =
      await buildAssistantContext(auth.user, effectiveScope);

    const answer = await askGeminiAssistant(parsed.data.messages, contextText);

    if (parsed.data.replaceLastAssistant) {
      const previousAssistant = await prisma.assistantMessage.findFirst({
        where: { conversationId: conv.id, role: "assistant" },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (previousAssistant) {
        await prisma.assistantMessage.delete({
          where: { id: previousAssistant.id },
        });
      }
      await prisma.assistantMessage.create({
        data: {
          conversationId: conv.id,
          role: "assistant",
          content: answer,
          isVoice: false,
        },
      });
    } else {
      await prisma.assistantMessage.createMany({
        data: [
          ...(lastUserMessage
            ? [
                {
                  conversationId: conv.id,
                  role: "user",
                  content: lastUserMessage.content,
                  isVoice: false,
                },
              ]
            : []),
          {
            conversationId: conv.id,
            role: "assistant",
            content: answer,
            isVoice: false,
          },
        ],
      });
    }

    await prisma.assistantConversation.update({
      where: { id: conv.id },
      data: { scope: effectiveScope },
    });

    return Response.json({
      answer,
      conversationId: conv.id,
      conversationTitle: conv.title,
      scope: effectiveScope,
      totalActive,
      includedCount,
    });
  } catch (error) {
    return handleAiRouteError(
      "POST /api/assistant",
      error,
      "Impossible d'obtenir une réponse de l'assistant. Veuillez réessayer."
    );
  }
}
