import { z } from "zod";

export const genderSchema = z.enum(["MALE", "FEMALE"]);
export type Gender = z.infer<typeof genderSchema>;

export const residenceAreaSchema = z.enum(["URBAN", "RURAL"]);
export type ResidenceArea = z.infer<typeof residenceAreaSchema>;

export const GENDER_LABELS: Record<Gender, string> = {
  MALE: "Homme",
  FEMALE: "Femme",
};

export const RESIDENCE_LABELS: Record<ResidenceArea, string> = {
  URBAN: "Urbain",
  RURAL: "Rural",
};

/**
 * Normalizes blank or whitespace-only text values into `null`.
 */
export function normalizeOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes a phone number by stripping dashes, spaces, and dots (e.g. `76-790-65-64` -> `767906564`).
 */
export function normalizePhone(value: unknown): string | null {
  const normalized = normalizeOptionalString(value);
  if (normalized === null) return null;
  const cleaned = normalized.replace(/[\s\-–—.]+/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Normalizes handwritten gender values (`H`, `M`, `Homme`, `F`, `Femme`) into `Gender`.
 */
export function normalizeGender(value: unknown): Gender | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (["h", "homme", "m", "masculin", "male"].includes(normalized)) {
    return "MALE";
  }
  if (["f", "femme", "feminin", "féminin", "female"].includes(normalized)) {
    return "FEMALE";
  }
  return null;
}

/**
 * Normalizes handwritten residence area values (`Urbain`, `Rural`, `U`, `R`) into `ResidenceArea`.
 */
export function normalizeResidenceArea(value: unknown): ResidenceArea | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (["u", "urbain", "urbaine", "urban"].includes(normalized)) {
    return "URBAN";
  }
  if (["r", "rural", "rurale"].includes(normalized)) {
    return "RURAL";
  }
  return null;
}

/**
 * Normalizes French/English boolean strings (`Oui`/`Non`) or booleans into `boolean | null`.
 */
export function normalizeBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
    return null;
  }
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (["oui", "o", "yes", "y", "true", "1"].includes(normalized)) {
    return true;
  }
  if (["non", "n", "no", "false", "0"].includes(normalized)) {
    return false;
  }
  return null;
}

/**
 * Normalizes an extracted age into a valid integer within [1, 120] or `null`.
 */
export function normalizeAge(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const rounded = Math.round(value);
    return rounded >= 1 && rounded <= 120 ? rounded : null;
  }
  if (typeof value === "string") {
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 120) {
      return parsed;
    }
  }
  return null;
}

const optionalEmailSchema = z
  .preprocess(normalizeOptionalString, z.string().nullable())
  .refine(
    (val) => val === null || z.email().safeParse(val).success,
    "Adresse e-mail invalide"
  )
  .transform((val) => (val === null ? null : val.toLowerCase()));

export function isValidEmailOrEmpty(value: string | null | undefined): boolean {
  const normalized = normalizeOptionalString(value);
  if (normalized === null) return true;
  return z.email().safeParse(normalized).success;
}

/**
 * Raw OCR row schema: preserves incomplete/messy values (like truncated emails)
 * so the operator can review and fix them in the UI before saving to PostgreSQL.
 */
export const extractedParticipantSchema = z.object({
  fullName: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string()
  ),
  phone: z.preprocess(normalizePhone, z.string().nullable()),
  gender: z.preprocess(normalizeGender, genderSchema.nullable()),
  age: z.preprocess(normalizeAge, z.number().int().min(1).max(120).nullable()),
  hasDisability: z.preprocess(normalizeBoolean, z.boolean().nullable()),
  email: z.preprocess(normalizeOptionalString, z.string().nullable()),
  residenceArea: z.preprocess(
    normalizeResidenceArea,
    residenceAreaSchema.nullable()
  ),
  consentGiven: z.preprocess(normalizeBoolean, z.boolean().nullable()),
  hasSigned: z.preprocess((v) => normalizeBoolean(v) ?? false, z.boolean()),
  warning: z.preprocess(normalizeOptionalString, z.string().nullable()).optional(),
});

export type ExtractedParticipant = z.infer<typeof extractedParticipantSchema>;

/**
 * Strict schema enforced when saving or updating a Participant in PostgreSQL.
 */
export const participantInputSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Le prénom et nom sont requis")
    .max(200, "Le prénom et nom ne peuvent pas dépasser 200 caractères"),
  phone: z.preprocess(
    normalizePhone,
    z.string().max(40, "Le numéro de téléphone est trop long").nullable()
  ),
  gender: z.preprocess(normalizeGender, genderSchema.nullable()),
  age: z.preprocess(
    (v) => (v === "" || v === undefined ? null : normalizeAge(v)),
    z.number().int().min(1, "Âge invalide").max(120, "Âge invalide").nullable()
  ),
  hasDisability: z.preprocess(normalizeBoolean, z.boolean().nullable()),
  email: optionalEmailSchema,
  residenceArea: z.preprocess(
    normalizeResidenceArea,
    residenceAreaSchema.nullable()
  ),
  consentGiven: z.preprocess(normalizeBoolean, z.boolean().nullable()),
  hasSigned: z.boolean().default(false),
});

export type ParticipantInput = z.infer<typeof participantInputSchema>;

export const participantPatchSchema = participantInputSchema.partial();

export const createParticipantsBatchSchema = z.object({
  participants: z
    .array(participantInputSchema)
    .min(1, "Au moins un participant est requis")
    .max(200, "Maximum 200 participants par enregistrement"),
});

export interface ParticipantOwnerDTO {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
}

export interface ParticipantDTO {
  id: string;
  userId?: string | null;
  user?: ParticipantOwnerDTO | null;
  fullName: string;
  phone: string | null;
  gender: Gender | null;
  age: number | null;
  hasDisability: boolean | null;
  email: string | null;
  residenceArea: ResidenceArea | null;
  consentGiven: boolean | null;
  hasSigned: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}
