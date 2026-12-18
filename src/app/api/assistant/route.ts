import { buildAssistantContext } from "@/features/assistant/context";
import { assistantRequestSchema } from "@/features/assistant/schemas";
import { readJsonBody, validationErrorResponse } from "@/lib/api";
import { askGeminiAssistant } from "@/lib/gemini";
import { requireAuth } from "@/lib/supabase/auth";

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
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
    console.error("[POST /api/assistant]", error);
    return Response.json(
      {
        error:
          "Impossible d'obtenir une réponse de l'assistant. Veuillez réessayer.",
      },
      { status: 500 }
    );
  }
}
