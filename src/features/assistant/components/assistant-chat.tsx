"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "cn";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Check,
  Copy,
  FileCheck2,
  HelpCircle,
  History,
  Loader2,
  MailWarning,
  MessageSquare,
  Mic,
  RefreshCw,
  Sparkles,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AssistantMessageContent } from "@/features/assistant/components/assistant-message-content";
import {
  HttpError,
  fetchWithTimeout,
  readApiJson,
  toUserErrorMessage,
} from "@/lib/http";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timeLabel: string;
  isVoice?: boolean;
}

interface ConversationSummary {
  id: string;
  title: string;
  scope: "all" | "mine";
  updatedAt: string;
  messageCount: number;
}

interface AssistantChatProps {
  isAdmin: boolean;
  scope: "all" | "mine";
  onScopeChange: (scope: "all" | "mine") => void;
  activeCount: number;
  userFirstName?: string | null;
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

const WAVE_DELAYS_MS = [0, 120, 240, 80, 180, 60, 200];

const SUGGESTION_CARDS = [
  {
    title: "Résumé statistique",
    prompt:
      "Fais-moi un résumé complet des statistiques actuelles (répartition H/F, Urbain/Rural, âges et consentements).",
    icon: BarChart3,
    accentClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  },
  {
    title: "E-mails incomplets",
    prompt:
      "Quels participants ont une adresse e-mail manquante ou incomplète ?",
    icon: MailWarning,
    accentClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  {
    title: "Signatures & consentement",
    prompt:
      "Liste les participants sans signature d'émargement ou sans consentement.",
    icon: FileCheck2,
    accentClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  {
    title: "Guide d'utilisation",
    prompt:
      "Comment extraire une nouvelle fiche papier et exporter les données en Excel ?",
    icon: HelpCircle,
    accentClass: "bg-muted text-foreground",
  },
] as const;

function formatTimeLabel(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatConversationDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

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
  userFirstName,
}: AssistantChatProps) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = React.useState<string | null>(
    null
  );
  const [conversations, setConversations] = React.useState<
    ConversationSummary[]
  >([]);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = React.useState(false);
  const [isLoadingConversation, setIsLoadingConversation] =
    React.useState(false);
  const [deletingConvId, setDeletingConvId] = React.useState<string | null>(
    null
  );
  const [input, setInput] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [isTranscribing, setIsTranscribing] = React.useState(false);
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [isAuthError, setIsAuthError] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [showScrollDown, setShowScrollDown] = React.useState(false);

  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const endRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const cancelRecordingRef = React.useRef(false);
  const messagesRef = React.useRef<ChatMessage[]>(messages);
  const scopeRef = React.useRef<"all" | "mine">(scope);
  const conversationIdRef = React.useRef<string | null>(conversationId);

  React.useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  React.useEffect(() => {
    scopeRef.current = scope;
  }, [scope]);

  React.useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  const loadConversations = React.useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const response = await fetch("/api/assistant/conversations", {
        cache: "no-store",
      });
      const data = await readApiJson<{
        conversations?: ConversationSummary[];
        error?: string;
      }>(response, "Impossible de charger l'historique.");
      setConversations(data.conversations ?? []);
    } catch {
      // Non-blocking history fetch failure.
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/assistant/conversations", {
          cache: "no-store",
        });
        const data = await readApiJson<{
          conversations?: ConversationSummary[];
          error?: string;
        }>(response, "Impossible de charger l'historique.");
        if (!cancelled) {
          setConversations(data.conversations ?? []);
        }
      } catch {
        // Non-blocking initial history fetch failure.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function openConversation(id: string) {
    if (isSending || isRecording) return;
    setIsLoadingConversation(true);
    setError(null);
    setIsAuthError(false);
    try {
      const response = await fetch(`/api/assistant/conversations/${id}`, {
        cache: "no-store",
      });
      const data = await readApiJson<{
        conversation?: {
          id: string;
          title: string;
          scope: "all" | "mine";
          messages: Array<{
            id: string;
            role: "user" | "assistant";
            content: string;
            isVoice: boolean;
            createdAt: string;
          }>;
        };
        error?: string;
      }>(response, "Impossible de charger cette conversation.");

      if (!data.conversation) {
        throw new Error("Conversation introuvable.");
      }

      setConversationId(data.conversation.id);
      if (isAdmin && data.conversation.scope !== scope) {
        onScopeChange(data.conversation.scope);
      }
      setMessages(
        data.conversation.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          isVoice: m.isVoice,
          timeLabel: formatTimeLabel(m.createdAt),
        }))
      );
      setHistoryOpen(false);
      setShowScrollDown(false);
    } catch (err) {
      setIsAuthError(err instanceof HttpError && err.status === 401);
      setError(
        toUserErrorMessage(err, "Impossible de charger cette conversation.")
      );
    } finally {
      setIsLoadingConversation(false);
    }
  }

  async function deleteConversation(id: string) {
    setDeletingConvId(id);
    setError(null);
    try {
      const response = await fetch(`/api/assistant/conversations/${id}`, {
        method: "DELETE",
      });
      await readApiJson<{ error?: string }>(
        response,
        "Impossible de supprimer cette conversation."
      );
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        setConversationId(null);
        setMessages([]);
        setShowScrollDown(false);
      }
    } catch (err) {
      setError(
        toUserErrorMessage(err, "Impossible de supprimer cette conversation.")
      );
    } finally {
      setDeletingConvId(null);
    }
  }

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

  function resetTextareaHeight() {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }

  function handleThreadScroll() {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setShowScrollDown(distanceFromBottom > 120);
  }

  function scrollToBottom() {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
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
      timeLabel: formatTimeLabel(),
      isVoice: true,
    };

    setMessages([...previousMessages, optimisticUser]);
    setError(null);
    setIsAuthError(false);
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
      if (conversationIdRef.current) {
        formData.append("conversationId", conversationIdRef.current);
      }

      const response = await fetchWithTimeout(
        "/api/assistant",
        {
          method: "POST",
          body: formData,
        },
        45000
      );

      const data = await readApiJson<{
        transcript?: string;
        answer?: string;
        conversationId?: string;
        error?: string;
      }>(response, "Impossible de traiter votre question vocale.");

      if (!data.answer) {
        throw new Error("Réponse vide reçue depuis l'assistant.");
      }

      if (data.conversationId) {
        setConversationId(data.conversationId);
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
          timeLabel: formatTimeLabel(),
        },
      ]);
      void loadConversations();
    } catch (err) {
      setMessages(previousMessages);
      setIsAuthError(err instanceof HttpError && err.status === 401);
      setError(
        toUserErrorMessage(
          err,
          "Erreur lors de l'envoi du message vocal."
        )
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

  async function requestCompletion(
    conversation: ChatMessage[],
    options?: { replaceLastAssistant?: boolean }
  ) {
    const response = await fetchWithTimeout(
      "/api/assistant",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.slice(-20).map(({ role, content }) => ({
            role,
            content,
          })),
          scope: isAdmin ? scope : "mine",
          conversationId,
          replaceLastAssistant: options?.replaceLastAssistant ?? false,
        }),
      },
      45000
    );

    const data = await readApiJson<{
      answer?: string;
      conversationId?: string;
      error?: string;
    }>(response, "Impossible d'obtenir une réponse de l'assistant.");

    if (!data.answer) {
      throw new Error("Réponse vide reçue depuis l'assistant.");
    }

    if (data.conversationId) {
      setConversationId(data.conversationId);
    }

    return data.answer;
  }

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isSending || isRecording) return;

    const previousMessages = messages;
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
      timeLabel: formatTimeLabel(),
    };
    const nextMessages = [...previousMessages, userMsg];

    setMessages(nextMessages);
    setInput("");
    resetTextareaHeight();
    setError(null);
    setIsAuthError(false);
    setIsTranscribing(false);
    setIsSending(true);

    try {
      const answer = await requestCompletion(nextMessages);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: answer,
          timeLabel: formatTimeLabel(),
        },
      ]);
      void loadConversations();
    } catch (err) {
      setMessages(previousMessages);
      setInput(trimmed);
      setIsAuthError(err instanceof HttpError && err.status === 401);
      setError(
        toUserErrorMessage(
          err,
          "Erreur lors de la communication avec l'assistant."
        )
      );
    } finally {
      setIsSending(false);
    }
  }

  async function regenerateLast() {
    if (isSending || isRecording || messages.length < 2) return;
    const last = messages[messages.length - 1];
    if (last.role !== "assistant") return;

    const previousMessages = messages;
    const withoutLast = messages.slice(0, -1);

    setMessages(withoutLast);
    setError(null);
    setIsAuthError(false);
    setIsTranscribing(false);
    setIsSending(true);

    try {
      const answer = await requestCompletion(withoutLast, {
        replaceLastAssistant: true,
      });
      setMessages([
        ...withoutLast,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: answer,
          timeLabel: formatTimeLabel(),
        },
      ]);
      void loadConversations();
    } catch (err) {
      setMessages(previousMessages);
      setIsAuthError(err instanceof HttpError && err.status === 401);
      setError(
        toUserErrorMessage(err, "Impossible de régénérer la réponse.")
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

  const trimmedFirstName = userFirstName?.trim();
  const scopeLabel =
    isAdmin && scope === "all" ? "tous les participants" : "vos participants";
  const recordingProgress = Math.min(
    100,
    (recordingSeconds / MAX_RECORDING_SECONDS) * 100
  );

  return (
    <section
      aria-label="Espace de discussion Assistant IA"
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border bg-background shadow-sm"
    >
      {/* Slim contextual toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-4 py-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-500" />
            <span>
              <strong className="font-medium text-foreground">
                {activeCount}
              </strong>{" "}
              participant{activeCount > 1 ? "s" : ""} actif
              {activeCount > 1 ? "s" : ""}
            </span>
          </div>

          {isAdmin ? (
            <div className="inline-flex rounded-lg border bg-background p-0.5 shadow-2xs">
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
          ) : (
            <Badge variant="secondary" className="text-[11px]">
              Mon espace
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={historyOpen ? "secondary" : "ghost"}
            size="xs"
            disabled={isSending || isRecording}
            onClick={() => {
              const next = !historyOpen;
              setHistoryOpen(next);
              if (next) void loadConversations();
            }}
            className="gap-1.5"
          >
            <History className="size-3.5" />
            <span className="hidden sm:inline">Historique</span>
            {conversations.length > 0 && (
              <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                {conversations.length}
              </Badge>
            )}
          </Button>

          <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
            <Sparkles className="size-3 text-primary" />
            Gemini
          </Badge>

          {(messages.length > 0 || conversationId) && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={isSending || isRecording}
              onClick={() => {
                setConversationId(null);
                setMessages([]);
                setError(null);
                setIsAuthError(false);
                setHistoryOpen(false);
                setShowScrollDown(false);
              }}
              className="gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <SquarePen className="size-3.5" />
              Nouveau chat
            </Button>
          )}
        </div>
      </div>

      {/* History overlay panel (keeps viewport layout fixed) */}
      {historyOpen && (
        <div className="absolute inset-0 top-[45px] z-20 flex bg-black/25 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-sm flex-col border-r bg-background shadow-xl">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <History className="size-4 text-primary" />
                <p className="font-heading text-sm font-semibold">
                  Conversations récentes
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setHistoryOpen(false)}
                aria-label="Fermer l'historique"
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {isLoadingHistory && conversations.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Chargement…
                </div>
              ) : conversations.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  Aucune conversation enregistrée pour le moment.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv.id === conversationId;
                  return (
                    <div
                      key={conv.id}
                      className={cn(
                        "group flex items-start gap-2 rounded-xl border p-2.5 transition-colors",
                        isActive
                          ? "border-primary/40 bg-primary/5"
                          : "border-transparent bg-muted/30 hover:border-border hover:bg-muted/60"
                      )}
                    >
                      <button
                        type="button"
                        disabled={isLoadingConversation}
                        onClick={() => void openConversation(conv.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate text-xs font-medium text-foreground">
                            {conv.title}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatConversationDate(conv.updatedAt)} ·{" "}
                          {conv.messageCount} msg
                        </p>
                      </button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={deletingConvId === conv.id}
                        onClick={() => void deleteConversation(conv.id)}
                        aria-label={`Supprimer ${conv.title}`}
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                      >
                        {deletingConvId === conv.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          <div
            className="flex-1"
            onClick={() => setHistoryOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Scrollable conversation area */}
      <div
        ref={scrollContainerRef}
        onScroll={handleThreadScroll}
        className="relative min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
      >
        {messages.length === 0 ? (
          <div className="relative mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center py-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,var(--color-primary)_0%,transparent_70%)] opacity-[0.045]"
            />

            <div className="relative flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md ring-4 ring-primary/10 sm:size-11">
              <Sparkles className="size-5" />
            </div>

            <div className="relative mt-3 space-y-1 text-center">
              <h2 className="font-heading text-xl font-semibold tracking-tight sm:text-2xl">
                {trimmedFirstName
                  ? `Bonjour, ${trimmedFirstName}`
                  : "Que souhaitez-vous analyser ?"}
              </h2>
              {trimmedFirstName && (
                <p className="font-heading text-sm font-medium text-muted-foreground sm:text-base">
                  Que souhaitez-vous analyser ?
                </p>
              )}
              <p className="mx-auto max-w-md text-xs text-muted-foreground sm:text-sm">
                Interrogez {scopeLabel} ({activeCount} actif
                {activeCount > 1 ? "s" : ""}) en temps réel ou demandez de
                l&apos;aide sur l&apos;outil.
              </p>
            </div>

            <div className="relative mt-4 grid w-full gap-2.5 sm:mt-5 sm:grid-cols-2">
              {SUGGESTION_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    disabled={isSending || isRecording}
                    onClick={() => void sendMessage(card.prompt)}
                    className="group flex items-start gap-3 rounded-xl border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-sm disabled:pointer-events-none disabled:opacity-50"
                  >
                    <div
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg",
                        card.accentClass
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-heading text-sm font-semibold text-foreground">
                          {card.title}
                        </span>
                        <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                      <p className="line-clamp-2 text-[11px] text-muted-foreground sm:text-xs">
                        {card.prompt}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="relative mt-3.5 inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-3 py-1 text-[11px] text-muted-foreground">
              <Mic className="size-3 text-primary" />
              <span>
                Astuce : cliquez sur le micro pour poser votre question à la
                voix
              </span>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-6">
            {messages.map((message, index) => {
              const isUser = message.role === "user";
              const isLastAssistant =
                !isUser && index === messages.length - 1;

              if (isUser) {
                return (
                  <div
                    key={message.id}
                    className="flex flex-col items-end gap-1 animate-in fade-in-0 slide-in-from-bottom-2 duration-200"
                  >
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-xs sm:max-w-[75%]">
                      {message.isVoice && (
                        <div className="mb-1 inline-flex items-center gap-1 text-[10px] opacity-80">
                          <Mic className="size-3" />
                          Vocal transcrit
                        </div>
                      )}
                      <div className="whitespace-pre-wrap break-words">
                        {message.content}
                      </div>
                    </div>
                    <span className="px-1 text-[10px] text-muted-foreground">
                      {message.timeLabel}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={message.id}
                  className="flex items-start gap-3 animate-in fade-in-0 slide-in-from-bottom-2 duration-200"
                >
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border bg-muted/60 text-foreground">
                    <Sparkles className="size-4" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-heading font-semibold text-foreground">
                        Assistant ACCEENT
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {message.timeLabel}
                      </span>
                    </div>

                    <div className="rounded-2xl rounded-tl-sm border bg-card/60 px-4 py-3 shadow-2xs">
                      <AssistantMessageContent content={message.content} />
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                        onClick={() => void handleCopy(message)}
                      >
                        {copiedId === message.id ? (
                          <>
                            <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                            Copié
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            Copier
                          </>
                        )}
                      </Button>

                      {isLastAssistant && !isSending && !isRecording && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                          onClick={() => void regenerateLast()}
                        >
                          <RefreshCw className="size-3" />
                          Régénérer
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start gap-3 animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
                <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border bg-muted/60 text-foreground">
                  <Sparkles className="size-4 animate-pulse" />
                </div>
                <div className="space-y-1.5 pt-1">
                  <span className="font-heading text-xs font-semibold text-foreground">
                    Assistant ACCEENT
                  </span>
                  <div className="flex items-center gap-2.5 rounded-2xl rounded-tl-sm border bg-card/60 px-4 py-3 text-sm text-muted-foreground shadow-2xs">
                    <span className="flex items-center gap-1">
                      <span className="size-1.5 rounded-full bg-primary animate-bounce [animation-delay:0ms]" />
                      <span className="size-1.5 rounded-full bg-primary animate-bounce [animation-delay:150ms]" />
                      <span className="size-1.5 rounded-full bg-primary animate-bounce [animation-delay:300ms]" />
                    </span>
                    <span>
                      {isTranscribing
                        ? "Transcription et analyse…"
                        : "Réflexion en cours…"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Floating scroll-to-bottom button */}
      {showScrollDown && messages.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-10 flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={scrollToBottom}
            aria-label="Descendre en bas de la conversation"
            className="pointer-events-auto rounded-full bg-background/95 shadow-md backdrop-blur"
          >
            <ArrowDown className="size-4" />
          </Button>
        </div>
      )}

      {/* Unified pill composer dock */}
      <div className="shrink-0 border-t bg-background/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <form
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-3xl space-y-2"
        >
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <div className="flex flex-wrap items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error}</span>
                {isAuthError && (
                  <Link
                    href="/login"
                    className="font-medium underline underline-offset-4 hover:opacity-80"
                  >
                    Se reconnecter
                  </Link>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => {
                  setError(null);
                  setIsAuthError(false);
                }}
                aria-label="Fermer l'erreur"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          )}

          {isRecording ? (
            <div className="relative overflow-hidden rounded-2xl border border-destructive/40 bg-destructive/5 px-4 py-3 shadow-xs">
              <div
                aria-hidden="true"
                className="absolute bottom-0 left-0 h-0.5 bg-destructive/70 transition-all duration-500"
                style={{ width: `${recordingProgress}%` }}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-6 items-center gap-1" aria-hidden="true">
                    {WAVE_DELAYS_MS.map((delay, idx) => (
                      <span
                        key={idx}
                        className="h-5 w-1 origin-center rounded-full bg-destructive animate-[voice-wave_0.9s_ease-in-out_infinite]"
                        style={{ animationDelay: `${delay}ms` }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      Enregistrement…
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {formatDuration(recordingSeconds)} /{" "}
                      {formatDuration(MAX_RECORDING_SECONDS)}
                    </span>
                  </div>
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
                    className="rounded-full"
                  >
                    <ArrowUp className="size-4" />
                    Envoyer
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border bg-card shadow-xs transition-all focus-within:border-foreground/30 focus-within:ring-4 focus-within:ring-ring/20">
              <textarea
                ref={textareaRef}
                aria-label="Votre question pour l'assistant IA"
                value={input}
                onChange={(e) => {
                  const target = e.target;
                  setInput(target.value);
                  target.style.height = "auto";
                  target.style.height = `${Math.min(target.scrollHeight, 128)}px`;
                  if (error) setError(null);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Posez votre question sur les participants ou l'application…"
                rows={1}
                maxLength={4000}
                disabled={isSending}
                className="max-h-32 min-h-[40px] w-full resize-none bg-transparent px-4 pt-2.5 pb-0.5 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
              />

              <div className="flex items-center justify-between gap-2 px-2.5 pt-0.5 pb-1.5">
                <div className="flex items-center gap-2 px-1.5 text-[11px] text-muted-foreground">
                  <span className="hidden sm:inline">
                    Entrée pour envoyer · Maj+Entrée retour à la ligne
                  </span>
                  {input.length > 3200 && (
                    <span className="font-mono">
                      {input.length} / 4000
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isSending}
                    onClick={() => void startRecording()}
                    aria-label="Poser une question vocale"
                    title="Question vocale (max 2 min)"
                    className="size-9 rounded-full text-muted-foreground hover:text-foreground"
                  >
                    <Mic className="size-4" />
                  </Button>
                  <Button
                    type="submit"
                    size="icon"
                    disabled={!input.trim() || isSending}
                    aria-label="Envoyer la question"
                    className="size-9 rounded-full"
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          <p className="text-center text-[11px] text-muted-foreground">
            Données limitées à votre rôle ({isAdmin ? "Admin" : "Auteur"}). Les
            messages vocaux sont transcrits par Gemini sans conservation.
          </p>
        </form>
      </div>
    </section>
  );
}
