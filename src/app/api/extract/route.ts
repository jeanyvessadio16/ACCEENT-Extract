import { extractParticipantsFromFile } from "@/lib/gemini";
import { requireAuthResponse } from "@/lib/supabase/auth";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 Mo

export async function POST(request: Request) {
  const unauthorized = await requireAuthResponse();
  if (unauthorized) return unauthorized;

  try {
    const formData = await request.formData();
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
            "La taille du fichier doit être comprise entre 1 octet et 15 Mo.",
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const participants = await extractParticipantsFromFile(buffer, mimeType);

    return Response.json({ participants });
  } catch (error) {
    console.error("[POST /api/extract]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Erreur lors de l'extraction de la fiche.";
    return Response.json({ error: message }, { status: 500 });
  }
}
