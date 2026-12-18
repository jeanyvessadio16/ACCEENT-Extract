import { GoogleGenAI } from "@google/genai";
import {
  extractedParticipantSchema,
  type ExtractedParticipant,
} from "@/features/participants/schemas";

const EXTRACTION_PROMPT = `Tu es un assistant spécialisé dans l'extraction OCR de fiches manuscrites de présence et de consentement (Consortium Jeunesse Sénégal / ACCEENT).

Analyse ce document et extrais UNIQUEMENT les lignes des participants du tableau central (ignore l'en-tête du programme, le texte juridique, les lignes entièrement vides et le bloc d'attestation de l'interprète en bas de page).

Pour chaque participant présent dans le tableau, retourne les champs suivants :
- fullName : Prénom et Nom exacts (tel qu'écrits, en corrigeant seulement la casse si nécessaire).
- phone : Numéro de téléphone sans tirets, ni espaces, ni points (uniquement les chiffres et un éventuel + initial, ex. 767906564, ou null si absent).
- gender : "MALE" si Sexe est H, M ou Homme ; "FEMALE" si F ou Femme ; null si absent/illisible.
- age : Nombre entier (entre 1 et 120), ou null si absent/illisible.
- hasDisability : true si Situation de handicap = Oui, false si Non, null si vide/illisible.
- email : Adresse e-mail exacte telle qu'écrite sur la fiche, ou null si la case est vide. TRÈS IMPORTANT : n'invente JAMAIS un domaine manquant (par exemple, si la fiche indique "Sambabalde140@" ou "fatoumatabodian07@", recopie exactement ce qui est visible sans ajouter "gmail.com" ou autre).
- residenceArea : "URBAN" si Milieu de résidence = Urbain, "RURAL" si Rural, null si vide/illisible.
- consentGiven : true si Consentement = Oui, false si Non, null si vide/illisible.
- hasSigned : true s'il y a une signature ou un paraphe manuscrit dans la colonne Émargement (signature), false sinon.
- warning : Une courte note en français si un champ est incomplet, tronqué, raturé ou difficile à lire (ex: "Adresse e-mail incomplète sur la fiche", "Chiffre du téléphone incertain"), sinon null.

Retourne uniquement un objet JSON conforme au schéma demandé.`;

const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  properties: {
    participants: {
      type: "array",
      items: {
        type: "object",
        properties: {
          fullName: { type: "string" },
          phone: { anyOf: [{ type: "string" }, { type: "null" }] },
          gender: {
            anyOf: [{ type: "string", enum: ["MALE", "FEMALE"] }, { type: "null" }],
          },
          age: { anyOf: [{ type: "integer" }, { type: "null" }] },
          hasDisability: { anyOf: [{ type: "boolean" }, { type: "null" }] },
          email: { anyOf: [{ type: "string" }, { type: "null" }] },
          residenceArea: {
            anyOf: [{ type: "string", enum: ["URBAN", "RURAL"] }, { type: "null" }],
          },
          consentGiven: { anyOf: [{ type: "boolean" }, { type: "null" }] },
          hasSigned: { type: "boolean" },
          warning: { anyOf: [{ type: "string" }, { type: "null" }] },
        },
        required: [
          "fullName",
          "phone",
          "gender",
          "age",
          "hasDisability",
          "email",
          "residenceArea",
          "consentGiven",
          "hasSigned",
          "warning",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["participants"],
  additionalProperties: false,
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.Gemini_API_Key;
  if (!apiKey) {
    throw new Error(
      "Clé API Gemini manquante. Définissez GEMINI_API_KEY (ou Gemini_API_Key) dans .env.local."
    );
  }
  return new GoogleGenAI({ apiKey });
}

export async function extractParticipantsFromFile(
  buffer: Buffer,
  mimeType: string
): Promise<ExtractedParticipant[]> {
  const ai = getGeminiClient();
  const model = process.env.GEMINI_MODEL ?? "gemini-4-hydrogen";

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              data: buffer.toString("base64"),
              mimeType,
            },
          },
          { text: EXTRACTION_PROMPT },
        ],
      },
    ],
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseJsonSchema: EXTRACTION_JSON_SCHEMA,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Réponse vide reçue depuis Gemini lors de l'extraction.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new Error("Impossible d'analyser la réponse JSON retournée par Gemini.");
  }

  const rawArray = Array.isArray(parsedJson)
    ? parsedJson
    : typeof parsedJson === "object" &&
        parsedJson !== null &&
        "participants" in parsedJson &&
        Array.isArray((parsedJson as { participants: unknown }).participants)
      ? (parsedJson as { participants: unknown[] }).participants
      : null;

  if (!rawArray) {
    throw new Error("Format de réponse Gemini inattendu : liste de participants absente.");
  }

  const results: ExtractedParticipant[] = [];
  for (const item of rawArray) {
    const parsed = extractedParticipantSchema.safeParse(item);
    if (!parsed.success) continue;
    const row = parsed.data;
    const hasContent =
      row.fullName.length > 0 ||
      row.phone !== null ||
      row.email !== null;
    if (hasContent) {
      results.push(row);
    }
  }

  return results;
}
