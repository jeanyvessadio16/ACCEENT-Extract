import type { Prisma } from "@/generated/prisma/client";
import {
  genderSchema,
  residenceAreaSchema,
} from "@/lib/schemas/participant";

/**
 * Builds a Prisma `ParticipantWhereInput` from URL query parameters (`q`, `gender`, `residenceArea`, `consentGiven`).
 */
export function buildParticipantWhere(
  searchParams: URLSearchParams
): Prisma.ParticipantWhereInput {
  const where: Prisma.ParticipantWhereInput = {};

  const query = searchParams.get("q")?.trim();
  if (query) {
    where.OR = [
      { fullName: { contains: query, mode: "insensitive" } },
      { phone: { contains: query, mode: "insensitive" } },
      { email: { contains: query, mode: "insensitive" } },
    ];
  }

  const genderParam = searchParams.get("gender");
  const parsedGender = genderSchema.safeParse(genderParam);
  if (parsedGender.success) {
    where.gender = parsedGender.data;
  }

  const residenceParam = searchParams.get("residenceArea");
  const parsedResidence = residenceAreaSchema.safeParse(residenceParam);
  if (parsedResidence.success) {
    where.residenceArea = parsedResidence.data;
  }

  const consentParam = searchParams.get("consentGiven");
  if (consentParam === "true") {
    where.consentGiven = true;
  } else if (consentParam === "false") {
    where.consentGiven = false;
  } else if (consentParam === "null") {
    where.consentGiven = null;
  }

  return where;
}
