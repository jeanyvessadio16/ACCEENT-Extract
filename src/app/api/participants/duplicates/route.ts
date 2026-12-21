import { z } from "zod";
import { applyOwnershipFilter } from "@/features/participants/filters";
import { normalizePhone } from "@/features/participants/schemas";
import {
  handleApiError,
  readJsonBody,
  validationErrorResponse,
} from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

const duplicateCheckSchema = z.object({
  phones: z.array(z.string().max(50)).max(200).optional(),
  emails: z.array(z.string().max(320)).max(200).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const body = await readJsonBody(request);
    const parsed = duplicateCheckSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Requête invalide.");
    }

    const phones = Array.from(
      new Set(
        (parsed.data.phones ?? [])
          .map((p) => normalizePhone(p))
          .filter((p): p is string => Boolean(p))
      )
    );

    const emails = Array.from(
      new Set(
        (parsed.data.emails ?? [])
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e.length > 0)
      )
    );

    if (phones.length === 0 && emails.length === 0) {
      return Response.json({ existingPhones: [], existingEmails: [] });
    }

    const orClauses = [
      ...(phones.length > 0 ? [{ phone: { in: phones } }] : []),
      ...(emails.length > 0 ? [{ email: { in: emails } }] : []),
    ];

    const where = applyOwnershipFilter(
      { deletedAt: null, OR: orClauses },
      auth.user,
      null
    );

    const matches = await prisma.participant.findMany({
      where,
      select: {
        phone: true,
        email: true,
      },
    });

    const phoneSet = new Set(phones);
    const emailSet = new Set(emails);
    const existingPhones = new Set<string>();
    const existingEmails = new Set<string>();

    for (const match of matches) {
      if (match.phone && phoneSet.has(match.phone)) {
        existingPhones.add(match.phone);
      }
      if (match.email) {
        const lower = match.email.toLowerCase();
        if (emailSet.has(lower)) {
          existingEmails.add(lower);
        }
      }
    }

    return Response.json({
      existingPhones: Array.from(existingPhones),
      existingEmails: Array.from(existingEmails),
    });
  } catch (error) {
    return handleApiError(
      "POST /api/participants/duplicates",
      error,
      "Impossible de vérifier les doublons."
    );
  }
}
