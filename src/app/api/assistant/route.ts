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
import { requireAuth } from "@/lib/supabase/auth";

const MAX_AUDIO_SIZE_BYTES = 4 * 1024 * 1024; // 4 Mo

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

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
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

      return Response.json({
        transcript,
        answer,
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

    const { contextText, totalActive, includedCount } =
      await buildAssistantContext(auth.user, effectiveScope);

    const answer = await askGeminiAssistant(parsed.data.messages, contextText);

    return Response.json({
      answer,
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
