import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";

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
