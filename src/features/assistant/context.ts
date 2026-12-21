import { formatSessionLabel } from "@/features/participants/schemas";
import { prisma } from "@/lib/prisma";
import type { AppUser } from "@/lib/supabase/auth";
import { formatUserDisplayName } from "@/lib/supabase/config";

export const MAX_CONTEXT_PARTICIPANTS = 200;

export interface AssistantContextResult {
  contextText: string;
  totalActive: number;
  includedCount: number;
}

export async function buildAssistantContext(
  user: AppUser,
  scope: "all" | "mine"
): Promise<AssistantContextResult> {
  const effectiveScope: "all" | "mine" =
    user.role === "ADMIN" && scope === "all" ? "all" : "mine";
  const ownerWhere =
    user.role === "AUTHOR" || effectiveScope === "mine"
      ? { userId: user.id }
      : {};

  const activeWhere = { ...ownerWhere, deletedAt: null };
  const trashWhere = { ...ownerWhere, deletedAt: { not: null } };
  const includeOwner = user.role === "ADMIN" && effectiveScope === "all";

  const [
    totalActive,
    totalTrash,
    maleCount,
    femaleCount,
    urbanCount,
    ruralCount,
    consentYesCount,
    consentNoCount,
    signedCount,
    disabilityYesCount,
    missingEmailCount,
    missingPhoneCount,
    ageAgg,
    totalUsers,
    sessions,
    rows,
  ] = await Promise.all([
    prisma.participant.count({ where: activeWhere }),
    prisma.participant.count({ where: trashWhere }),
    prisma.participant.count({ where: { ...activeWhere, gender: "MALE" } }),
    prisma.participant.count({ where: { ...activeWhere, gender: "FEMALE" } }),
    prisma.participant.count({
      where: { ...activeWhere, residenceArea: "URBAN" },
    }),
    prisma.participant.count({
      where: { ...activeWhere, residenceArea: "RURAL" },
    }),
    prisma.participant.count({
      where: { ...activeWhere, consentGiven: true },
    }),
    prisma.participant.count({
      where: { ...activeWhere, consentGiven: false },
    }),
    prisma.participant.count({ where: { ...activeWhere, hasSigned: true } }),
    prisma.participant.count({
      where: { ...activeWhere, hasDisability: true },
    }),
    prisma.participant.count({
      where: { ...activeWhere, OR: [{ email: null }, { email: "" }] },
    }),
    prisma.participant.count({
      where: { ...activeWhere, OR: [{ phone: null }, { phone: "" }] },
    }),
    prisma.participant.aggregate({
      where: { ...activeWhere, age: { not: null } },
      _avg: { age: true },
      _min: { age: true },
      _max: { age: true },
      _count: { age: true },
    }),
    includeOwner ? prisma.user.count() : Promise.resolve(null),
    prisma.attendanceSession.findMany({
      where: ownerWhere,
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        programName: true,
        activity: true,
        sessionDate: true,
        location: true,
        _count: {
          select: {
            participants: { where: { deletedAt: null } },
          },
        },
      },
    }),
    prisma.participant.findMany({
      where: activeWhere,
      orderBy: { createdAt: "desc" },
      take: MAX_CONTEXT_PARTICIPANTS,
      select: {
        fullName: true,
        phone: true,
        gender: true,
        age: true,
        hasDisability: true,
        email: true,
        residenceArea: true,
        consentGiven: true,
        hasSigned: true,
        createdAt: true,
        session: {
          select: {
            programName: true,
            activity: true,
            sessionDate: true,
            location: true,
          },
        },
        ...(includeOwner
          ? {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  email: true,
                },
              },
            }
          : {}),
      },
    }),
  ]);

  const compactRows = rows.map((row) => {
    const owner =
      includeOwner && "user" in row && row.user
        ? formatUserDisplayName(row.user)
        : undefined;

    return {
      nom: row.fullName,
      telephone: row.phone,
      sexe: row.gender === "MALE" ? "H" : row.gender === "FEMALE" ? "F" : null,
      age: row.age,
      handicap: row.hasDisability,
      email: row.email,
      milieu:
        row.residenceArea === "URBAN"
          ? "Urbain"
          : row.residenceArea === "RURAL"
            ? "Rural"
            : null,
      consentement: row.consentGiven,
      signe: row.hasSigned,
      session: row.session ? formatSessionLabel(row.session) : null,
      creeLe: row.createdAt.toISOString().slice(0, 10),
      ...(owner ? { ajoutePar: owner } : {}),
    };
  });

  const payload = {
    role: user.role,
    scope: effectiveScope,
    utilisateur: formatUserDisplayName(user),
    statistiquesExactes: {
      actifs: totalActive,
      corbeille: totalTrash,
      hommes: maleCount,
      femmes: femaleCount,
      sexeNonRenseigne: totalActive - maleCount - femaleCount,
      urbain: urbanCount,
      rural: ruralCount,
      milieuNonRenseigne: totalActive - urbanCount - ruralCount,
      consentementOui: consentYesCount,
      consentementNon: consentNoCount,
      consentementNonRenseigne: totalActive - consentYesCount - consentNoCount,
      signes: signedCount,
      nonSignes: totalActive - signedCount,
      situationHandicapOui: disabilityYesCount,
      emailManquant: missingEmailCount,
      telephoneManquant: missingPhoneCount,
      ageMoyen:
        ageAgg._avg.age !== null ? Number(ageAgg._avg.age.toFixed(1)) : null,
      ageMin: ageAgg._min.age,
      ageMax: ageAgg._max.age,
      ageRenseigne: ageAgg._count.age,
      ...(totalUsers !== null ? { totalUtilisateurs: totalUsers } : {}),
    },
    sessions: sessions.map((s) => ({
      libelle: formatSessionLabel(s),
      lieu: s.location,
      participantsActifs: s._count.participants,
    })),
    listeParticipants: {
      inclus: rows.length,
      total: totalActive,
      tronquee: totalActive > rows.length,
      elements: compactRows,
    },
  };

  return {
    contextText: JSON.stringify(payload),
    totalActive,
    includedCount: rows.length,
  };
}
