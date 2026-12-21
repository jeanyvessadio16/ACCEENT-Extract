import { connection } from "next/server";
import writeXlsxFile, { type Row } from "write-excel-file/node";
import {
  applyOwnershipFilter,
  buildParticipantWhere,
  findDuplicateKeys,
} from "@/features/participants/filters";
import {
  GENDER_LABELS,
  RESIDENCE_LABELS,
  formatSessionLabel,
} from "@/features/participants/schemas";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";
import { formatUserDisplayName } from "@/lib/supabase/config";

function formatBooleanLabel(value: boolean | null): string {
  if (value === true) return "Oui";
  if (value === false) return "Non";
  return "";
}

export async function GET(request: Request) {
  await connection();
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get("scope");
    const duplicatesOnly = searchParams.get("duplicatesOnly") === "true";

    const where = applyOwnershipFilter(
      buildParticipantWhere(searchParams),
      auth.user,
      scopeParam
    );
    // Excel export always excludes trashed participants.
    where.deletedAt = null;

    if (duplicatesOnly) {
      const ownerScopeWhere = applyOwnershipFilter({}, auth.user, scopeParam);
      const { duplicatePhones, duplicateEmails } = await findDuplicateKeys(
        prisma,
        ownerScopeWhere
      );
      const dupPhoneList = Array.from(duplicatePhones);
      const dupEmailList = Array.from(duplicateEmails);
      const dupOrClauses = [
        ...(dupPhoneList.length > 0 ? [{ phone: { in: dupPhoneList } }] : []),
        ...(dupEmailList.length > 0 ? [{ email: { in: dupEmailList } }] : []),
      ];
      if (dupOrClauses.length > 0) {
        where.AND = [
          ...(Array.isArray(where.AND)
            ? where.AND
            : where.AND
              ? [where.AND]
              : []),
          { OR: dupOrClauses },
        ];
      } else {
        // Force empty export when no duplicates exist.
        where.id = "00000000-0000-0000-0000-000000000000";
      }
    }

    const includeOwnerColumn =
      auth.user.role === "ADMIN" && scopeParam !== "mine";

    const participants = await prisma.participant.findMany({
      where,
      orderBy: { createdAt: "asc" },
      include: {
        session: {
          select: {
            programName: true,
            activity: true,
            sessionDate: true,
            location: true,
          },
        },
        ...(includeOwnerColumn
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
    });

    const headerStyle = {
      fontWeight: "bold" as const,
      backgroundColor: "#E2E8F0",
      color: "#0F172A",
    };

    const headerRow: Row = [
      { value: "N°", ...headerStyle },
      { value: "Prénom/Nom", ...headerStyle },
      { value: "N° téléphone", ...headerStyle },
      { value: "Sexe", ...headerStyle },
      { value: "Âge", ...headerStyle },
      { value: "Situation de handicap", ...headerStyle },
      { value: "E-mail", ...headerStyle },
      { value: "Milieu de résidence", ...headerStyle },
      { value: "Consentement", ...headerStyle },
      { value: "Émargement", ...headerStyle },
      { value: "Session / Programme", ...headerStyle },
      { value: "Date fiche", ...headerStyle },
      { value: "Lieu", ...headerStyle },
      ...(includeOwnerColumn
        ? [{ value: "Ajouté par", ...headerStyle }]
        : []),
      { value: "Date d'ajout", ...headerStyle },
    ];

    const dataRows: Row[] = participants.map((p, index) => {
      const ownerCell: Row = includeOwnerColumn
        ? [
            {
              type: String,
              value:
                "user" in p && p.user
                  ? (formatUserDisplayName(p.user) ?? "—")
                  : "—",
            },
          ]
        : [];

      return [
        { type: Number, value: index + 1 },
        { type: String, value: p.fullName },
        { type: String, value: p.phone ?? "" },
        { type: String, value: p.gender ? GENDER_LABELS[p.gender] : "" },
        p.age !== null
          ? { type: Number, value: p.age }
          : { type: String, value: "" },
        { type: String, value: formatBooleanLabel(p.hasDisability) },
        { type: String, value: p.email ?? "" },
        {
          type: String,
          value: p.residenceArea ? RESIDENCE_LABELS[p.residenceArea] : "",
        },
        { type: String, value: formatBooleanLabel(p.consentGiven) },
        { type: String, value: p.hasSigned ? "Signé" : "Non signé" },
        {
          type: String,
          value: p.session ? formatSessionLabel(p.session) : "",
        },
        { type: String, value: p.session?.sessionDate ?? "" },
        { type: String, value: p.session?.location ?? "" },
        ...ownerCell,
        {
          type: Date,
          value: p.createdAt,
          format: "dd/mm/yyyy",
        },
      ];
    });

    const columns = [
      { width: 6 },
      { width: 28 },
      { width: 18 },
      { width: 10 },
      { width: 8 },
      { width: 22 },
      { width: 30 },
      { width: 20 },
      { width: 15 },
      { width: 14 },
      { width: 28 },
      { width: 18 },
      { width: 26 },
      ...(includeOwnerColumn ? [{ width: 24 }] : []),
      { width: 14 },
    ];

    const buffer = await writeXlsxFile([headerRow, ...dataRows], {
      sheet: "Participants",
      stickyRowsCount: 1,
      columns,
    }).toBuffer();

    const dateStamp = new Date().toISOString().slice(0, 10);

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="participants-acceent-${dateStamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(
      "GET /api/participants/export",
      error,
      "Impossible de générer l'export Excel."
    );
  }
}
