import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { GeminiAppError } from "@/lib/gemini";

export interface IdRouteContext {
  params: Promise<{ id: string }>;
}

const uuidSchema = z.uuid();

export function parseUuidParam(
  id: string,
  label: string
): { id: string } | { response: Response } {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    return {
      response: Response.json(
        { error: `Identifiant ${label} invalide.` },
        { status: 400 }
      ),
    };
  }
  return { id: parsed.data };
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function validationErrorResponse(
  error: z.ZodError,
  message = "Données invalides"
): Response {
  return Response.json(
    {
      error: message,
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    },
    { status: 400 }
  );
}

export function isPrismaNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

export function handleApiError(
  scope: string,
  error: unknown,
  fallbackMessage: string
): Response {
  console.error(`[${scope}]`, error);

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return Response.json(
        { error: "Un enregistrement avec ces informations existe déjà." },
        { status: 409 }
      );
    }
    if (error.code === "P2003") {
      return Response.json(
        { error: "Référence de données invalide." },
        { status: 400 }
      );
    }
    if (error.code === "P2025") {
      return Response.json(
        { error: "Élément introuvable." },
        { status: 404 }
      );
    }
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    return Response.json(
      {
        error:
          "Impossible de se connecter à la base de données. Veuillez réessayer.",
      },
      { status: 503 }
    );
  }

  return Response.json({ error: fallbackMessage }, { status: 500 });
}

export function handleAiRouteError(
  scope: string,
  error: unknown,
  fallbackMessage: string
): Response {
  if (error instanceof GeminiAppError) {
    console.error(`[${scope}]`, error);
    return Response.json({ error: error.message }, { status: error.status });
  }

  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status: unknown }).status === "number"
      ? (error as { status: number }).status
      : null;

  const msg =
    error instanceof Error ? error.message.toLowerCase() : "";

  if (status === 401 || status === 403) {
    console.error(`[${scope}]`, error);
    return Response.json(
      {
        error:
          "Service IA indisponible (configuration invalide). Contactez un administrateur.",
      },
      { status: 503 }
    );
  }

  if (status === 404) {
    console.error(`[${scope}]`, error);
    return Response.json(
      {
        error:
          "Le modèle IA configuré est indisponible. Contactez un administrateur.",
      },
      { status: 503 }
    );
  }

  if (status === 413) {
    console.error(`[${scope}]`, error);
    return Response.json(
      { error: "Le fichier envoyé est trop volumineux pour être analysé." },
      { status: 413 }
    );
  }

  if (
    status === 429 ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("rate limit")
  ) {
    console.error(`[${scope}]`, error);
    return Response.json(
      {
        error:
          "Quota du service IA temporairement atteint. Patientez quelques instants avant de réessayer.",
      },
      { status: 429 }
    );
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("deadline_exceeded") ||
    msg.includes("fetch failed") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout")
  ) {
    console.error(`[${scope}]`, error);
    return Response.json(
      {
        error:
          "Le service IA est temporairement surchargé ou inaccessible. Veuillez réessayer.",
      },
      { status: 503 }
    );
  }

  if (status === 400 || msg.includes("invalid_argument")) {
    console.error(`[${scope}]`, error);
    return Response.json(
      {
        error:
          "Le fichier ou la requête n'a pas pu être lu par l'IA. Vérifiez son format et réessayez.",
      },
      { status: 400 }
    );
  }

  return handleApiError(scope, error, fallbackMessage);
}
