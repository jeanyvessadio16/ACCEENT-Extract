import { handleAiRouteError } from "@/lib/api";
import { extractParticipantsFromFile } from "@/lib/gemini";
import { checkAndRecordAiRateLimit } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/supabase/auth";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 Mo (limite serverless Vercel)

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const rate = await checkAndRecordAiRateLimit(auth.user.id, "extract");
    if (!rate.allowed) return rate.response;

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return Response.json(
        { error: "Requête d'envoi de fichier invalide." },
        { status: 400 }
      );
    }

    const file = formData.get("file");

    if (!(file instanceof File)) {
      return Response.json(
        { error: "Aucun fichier fourni. Veuillez sélectionner une image ou un PDF." },
        { status: 400 }
      );
    }

    const mimeType = file.type === "image/jpg" ? "image/jpeg" : file.type;
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return Response.json(
        {
          error:
            "Format de fichier non pris en charge. Utilisez JPEG, PNG, WebP ou PDF.",
        },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
      return Response.json(
        {
          error:
            "La taille du fichier doit être comprise entre 1 octet et 4 Mo.",
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await extractParticipantsFromFile(buffer, mimeType);

    return Response.json({
      session: result.session,
      participants: result.participants,
    });
  } catch (error) {
    return handleAiRouteError(
      "POST /api/extract",
      error,
      "Erreur lors de l'extraction de la fiche."
    );
  }
}
