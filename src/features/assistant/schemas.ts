import { z } from "zod";

export const assistantMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z
    .string()
    .trim()
    .min(1, "Le message ne peut pas être vide.")
    .max(4000, "Le message est trop long (4000 caractères max)."),
});

export const assistantHistorySchema = z.array(assistantMessageSchema).max(19);

export const assistantRequestSchema = z.object({
  messages: z.array(assistantMessageSchema).min(1).max(20),
  scope: z.enum(["all", "mine"]).optional(),
  conversationId: z.uuid().nullable().optional(),
  replaceLastAssistant: z.boolean().optional(),
});

export type AssistantMessage = z.infer<typeof assistantMessageSchema>;
export type AssistantRequest = z.infer<typeof assistantRequestSchema>;
