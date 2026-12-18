"use client";

import * as React from "react";
import { cn } from "cn";
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  User,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isVoice?: boolean;
}

interface AssistantChatProps {
  isAdmin: boolean;
  scope: "all" | "mine";
  onScopeChange: (scope: "all" | "mine") => void;
  activeCount: number;
}

const MAX_AUDIO_SIZE_BYTES = 4 * 1024 * 1024;
const MAX_RECORDING_SECONDS = 120;

const PREFERRED_AUDIO_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
];

const SUGGESTED_PROMPTS = [
  "Fais-moi un résumé complet des statistiques actuelles.",
  "Quels participants ont une adresse e-mail manquante ou incomplète ?",
  "Quelle est la répartition Urbain / Rural et Femmes / Hommes ?",
  "Liste les participants sans signature d'émargement ou sans consentement.",
  "Quel est l'âge moyen, minimum et maximum des participants ?",
  "Comment extraire une nouvelle fiche et exporter les données en Excel ?",
];

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return PREFERRED_AUDIO_MIME_TYPES.find((mime) =>
    MediaRecorder.isTypeSupported(mime)
  );
}

function extensionForMimeType(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("mp4")) return "mp4";
  if (lower.includes("ogg")) return "ogg";
  return "webm";
}

export function AssistantChat({
  isAdmin,
  scope,
  onScopeChange,
  activeCount,
}: AssistantChatProps) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [isTranscribing, setIsTranscribing] = React.useState(false);
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const endRef = React.useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const cancelRecordingRef = React.useRef(false);
  const messagesRef = React.useRef<ChatMessage[]>(messages);
  const scopeRef = React.useRef<"all" | "mine">(scope);

  React.useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  React.useEffect(() => {
    scopeRef.current = scope;
  }, [scope]);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  React.useEffect(() => {
    if (!copiedId) return;
    const timer = setTimeout(() => setCopiedId(null), 1800);
    return () => clearTimeout(timer);
  }, [copiedId]);

  React.useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      setRecordingSeconds((prev) => {
        const next = prev + 1;
        if (next >= MAX_RECORDING_SECONDS) {
          const recorder = mediaRecorderRef.current;
          if (recorder && recorder.state !== "inactive") {
            recorder.stop();
          }
          return MAX_RECORDING_SECONDS;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording]);

  React.useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function cleanupStream() {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
  }

  async function sendVoiceMessage(blob: Blob) {
    if (blob.size === 0) {
      setError("L'enregistrement vocal est vide. Veuillez réessayer.");
      return;
    }

    if (blob.size > MAX_AUDIO_SIZE_BYTES) {
      setError(
        "Le message vocal dépasse la limite de 4 Mo. Veuillez enregistrer une question plus courte."
      );
      return;
    }

    const previousMessages = messagesRef.current;
    const placeholderId = crypto.randomUUID();
    const optimisticUser: ChatMessage = {
      id: placeholderId,
      role: "user",
      content: "Message vocal envoyé…",
      isVoice: true,
    };

    setMessages([...previousMessages, optimisticUser]);
    setError(null);
    setIsSending(true);
    setIsTranscribing(true);

    try {
      const formData = new FormData();
      const mimeType = blob.type || "audio/webm";
      formData.append(
        "audio",
        blob,
        `question-vocale.${extensionForMimeType(mimeType)}`
      );
      formData.append(
        "messages",
        JSON.stringify(
          previousMessages
            .slice(-19)
            .map(({ role, content }) => ({ role, content }))
        )
      );
      formData.append("scope", isAdmin ? scopeRef.current : "mine");

      const response = await fetch("/api/assistant", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json()) as {
        transcript?: string;
        answer?: string;
        error?: string;
      };

      if (!response.ok || !data.answer) {
        throw new Error(
          data.error ?? "Impossible de traiter votre question vocale."
        );
      }

      const finalTranscript = data.transcript?.trim() || "Message vocal";
      setMessages((prev) => [
        ...prev.map((msg) =>
          msg.id === placeholderId ? { ...msg, content: finalTranscript } : msg
        ),
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.answer as string,
        },
      ]);
    } catch (err) {
      setMessages(previousMessages);
      setError(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'envoi du message vocal."
      );
    } finally {
      setIsTranscribing(false);
      setIsSending(false);
    }
  }

  async function startRecording() {
    if (isSending || isRecording) return;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "L'enregistrement vocal n'est pas pris en charge par votre navigateur."
      );
      return;
    }

    setError(null);
    cancelRecordingRef.current = false;
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredMime = pickAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupStream();
        setIsRecording(false);
        setRecordingSeconds(0);
        setError("Une erreur est survenue pendant l'enregistrement audio.");
      };

      recorder.onstop = () => {
        const wasCancelled = cancelRecordingRef.current;
        const mimeType = recorder.mimeType || preferredMime || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        cleanupStream();
        setIsRecording(false);
        setRecordingSeconds(0);

        if (!wasCancelled) {
          void sendVoiceMessage(blob);
        }
      };

      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();
    } catch (err) {
      cleanupStream();
      setIsRecording(false);
      setRecordingSeconds(0);

      if (
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
      ) {
        setError(
          "Accès au microphone refusé. Autorisez le micro dans votre navigateur pour poser une question vocale."
        );
        return;
      }

      setError(
        "Impossible d'accéder au microphone. Vérifiez qu'un micro est connecté."
      );
    }
  }

  function stopRecording() {
    cancelRecordingRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }

  function cancelRecording() {
    cancelRecordingRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      cleanupStream();
      setIsRecording(false);
      setRecordingSeconds(0);
    }
  }

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isSending || isRecording) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };
    const nextMessages = [...messages, userMsg];

    setMessages(nextMessages);
    setInput("");
    setError(null);
    setIsTranscribing(false);
    setIsSending(true);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.slice(-20).map(({ role, content }) => ({
            role,
            content,
          })),
          scope: isAdmin ? scope : "mine",
        }),
      });

      const data = (await response.json()) as {
        answer?: string;
        error?: string;
      };

      if (!response.ok || !data.answer) {
        throw new Error(
          data.error ?? "Impossible d'obtenir une réponse de l'assistant."
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.answer as string,
        },
      ]);
    } catch (err) {
      setMessages(messages);
      setInput(trimmed);
      setError(
        err instanceof Error
          ? err.message
          : "Erreur lors de la communication avec l'assistant."
      );
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  }

  async function handleCopy(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  const scopeLabel =
    isAdmin && scope === "all" ? "tous les participants" : "vos participants";

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CardTitle>Assistant IA</CardTitle>
            <Badge variant="outline" className="gap-1">
              <Sparkles className="size-3 text-primary" />
              Gemini
            </Badge>
          </div>
          <CardDescription>
            Posez des questions à l&apos;écrit ou en vocal sur {scopeLabel} (
            {activeCount} actif{activeCount > 1 ? "s" : ""}) ou sur
            l&apos;utilisation de l&apos;application.
          </CardDescription>
        </div>

        <CardAction className="flex flex-wrap items-center justify-end gap-2">
          {isAdmin && (
            <div className="inline-flex rounded-lg border bg-muted/30 p-0.5">
              <Button
                type="button"
                size="xs"
                variant={scope === "all" ? "default" : "ghost"}
                onClick={() => onScopeChange("all")}
              >
                Tous
              </Button>
              <Button
                type="button"
                size="xs"
                variant={scope === "mine" ? "default" : "ghost"}
                onClick={() => onScopeChange("mine")}
              >
                Mes participants
              </Button>
            </div>
          )}

          {messages.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSending || isRecording}
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
            >
              <RotateCcw className="size-4" />
              Nouvelle conversation
            </Button>
          )}
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="h-[460px] space-y-4 overflow-y-auto rounded-xl border bg-muted/15 p-4 sm:h-[520px]">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
              <div className="space-y-2">
                <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Bot className="size-6" />
                </div>
                <p className="font-heading text-base font-medium">
                  Comment puis-je vous aider ?
                </p>
                <p className="mx-auto max-w-md text-xs text-muted-foreground sm:text-sm">
                  Interrogez vos données par écrit ou par message vocal :
                  statistiques, fiches incomplètes, recherche rapide ou guide pas
                  à pas.
                </p>
              </div>

              <div className="flex max-w-2xl flex-wrap justify-center gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending || isRecording}
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-lg border bg-background px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-muted disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((message) => {
                const isUser = message.role === "user";
                return (
                  <div
                    key={message.id}
                    className={cn(
                      "flex items-start gap-2.5",
                      isUser ? "justify-end" : "justify-start"
                    )}
                  >
                    {!isUser && (
                      <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Bot className="size-4" />
                      </div>
                    )}

                    <div
                      className={cn(
                        "group relative max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[78%]",
                        isUser
                          ? "bg-primary text-primary-foreground"
                          : "border bg-background text-foreground shadow-xs"
                      )}
                    >
                      {isUser && message.isVoice && (
                        <div className="mb-1 inline-flex items-center gap-1 text-[10px] opacity-80">
                          <Mic className="size-3" />
                          Vocal transcrit
                        </div>
                      )}

                      <div className="whitespace-pre-wrap break-words">
                        {message.content}
                      </div>

                      {!isUser && (
                        <div className="mt-2 flex justify-end border-t border-border/50 pt-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="h-6 gap-1 px-2 text-[11px] text-muted-foreground"
                            onClick={() => void handleCopy(message)}
                          >
                            {copiedId === message.id ? (
                              <>
                                <Check className="size-3 text-emerald-600" />
                                Copié
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" />
                                Copier
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                        <User className="size-4" />
                      </div>
                    )}
                  </div>
                );
              })}

              {isSending && (
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Bot className="size-4" />
                  </div>
                  <div className="flex items-center gap-2 rounded-2xl border bg-background px-3.5 py-2.5 text-sm text-muted-foreground shadow-xs">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    {isTranscribing
                      ? "Transcription et analyse en cours..."
                      : "Analyse en cours..."}
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </>
          )}
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-2">
          {isRecording ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="size-2.5 animate-pulse rounded-full bg-destructive" />
                <span className="text-sm font-medium">Enregistrement…</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {formatDuration(recordingSeconds)} /{" "}
                  {formatDuration(MAX_RECORDING_SECONDS)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={cancelRecording}
                >
                  <X className="size-4" />
                  Annuler
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={stopRecording}
                >
                  <Square className="size-3.5 fill-current" />
                  Envoyer le vocal
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <textarea
                aria-label="Votre question pour l'assistant IA"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError(null);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Posez votre question… (Entrée pour envoyer, Maj+Entrée pour un saut de ligne)"
                rows={2}
                maxLength={4000}
                disabled={isSending}
                className="min-h-16 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={isSending}
                  onClick={() => void startRecording()}
                  aria-label="Poser une question vocale"
                  title="Question vocale (max 2 min)"
                  className="sm:size-10"
                >
                  <Mic className="size-4" />
                </Button>
                <Button
                  type="submit"
                  disabled={!input.trim() || isSending}
                  className="flex-1 sm:h-10 sm:flex-initial"
                >
                  {isSending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  Envoyer
                </Button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">
            Les réponses s&apos;appuient uniquement sur les données accessibles à
            votre rôle ({isAdmin ? "Admin" : "Auteur"}). Les vocaux sont
            transcrits par Gemini et ne sont pas conservés.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
