import { z } from "zod";
import type { Prisma, PrismaClient, Role } from "@/generated/prisma/client";
import {
  genderSchema,
  residenceAreaSchema,
} from "@/features/participants/schemas";

const sessionUuidSchema = z.uuid();

/**
 * Builds a Prisma `ParticipantWhereInput` from URL query parameters (`q`, `gender`, `residenceArea`, `consentGiven`).
 */
export function buildParticipantWhere(
  searchParams: URLSearchParams
): Prisma.ParticipantWhereInput {
  const where: Prisma.ParticipantWhereInput = {
    deletedAt: searchParams.get("trash") === "true" ? { not: null } : null,
  };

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

  const sessionParam = searchParams.get("sessionId");
  if (sessionParam === "none") {
    where.sessionId = null;
  } else if (sessionParam && sessionUuidSchema.safeParse(sessionParam).success) {
    where.sessionId = sessionParam;
  }

  return where;
}

/**
 * Finds phone numbers and email addresses appearing more than once among active participants
 * within the caller's ownership scope.
 */
export async function findDuplicateKeys(
  prisma: PrismaClient,
  ownerWhere: Prisma.ParticipantWhereInput
): Promise<{ duplicatePhones: Set<string>; duplicateEmails: Set<string> }> {
  const [phoneGroups, emailGroups] = await Promise.all([
    prisma.participant.groupBy({
      by: ["phone"],
      where: {
        ...ownerWhere,
        deletedAt: null,
        phone: { not: null },
        NOT: { phone: "" },
      },
      _count: { id: true },
      having: {
        id: {
          _count: { gt: 1 },
        },
      },
    }),
    prisma.participant.groupBy({
      by: ["email"],
      where: {
        ...ownerWhere,
        deletedAt: null,
        email: { not: null },
        NOT: { email: "" },
      },
      _count: { id: true },
      having: {
        id: {
          _count: { gt: 1 },
        },
      },
    }),
  ]);

  const duplicatePhones = new Set<string>();
  for (const group of phoneGroups) {
    if (group.phone) duplicatePhones.add(group.phone);
  }

  const duplicateEmails = new Set<string>();
  for (const group of emailGroups) {
    if (group.email) duplicateEmails.add(group.email);
  }

  return { duplicatePhones, duplicateEmails };
}

/**
 * Enforces row-level ownership:
 * - `AUTHOR` can only access their own participants (`userId === user.id`).
 * - `ADMIN` sees all participants by default, or only their own when `scopeParam === "mine"`.
 */
export function applyOwnershipFilter(
  where: Prisma.ParticipantWhereInput,
  user: { id: string; role: Role },
  scopeParam: string | null
): Prisma.ParticipantWhereInput {
  if (user.role === "AUTHOR" || scopeParam === "mine") {
    where.userId = user.id;
  }
  return where;
}
