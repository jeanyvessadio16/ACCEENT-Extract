"use client";

import * as React from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  PenLine,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { AppSidebarShell } from "@/components/layout/app-sidebar-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AssistantChat } from "@/features/assistant/components/assistant-chat";
import { ParticipantDialog } from "@/features/participants/components/participant-dialog";
import {
  ParticipantsTable,
  type ParticipantFilters,
} from "@/features/participants/components/participants-table";
import { ReviewTable, type ReviewRow } from "@/features/participants/components/review-table";
import type { Role } from "@/generated/prisma/client";
import type {
  ExtractedParticipant,
  ParticipantDTO,
} from "@/features/participants/schemas";
import {
  fetchWithTimeout,
  readApiJson,
  toUserErrorMessage,
} from "@/lib/http";
import {
  MAX_RAW_IMAGE_BYTES,
  MAX_UPLOAD_BYTES,
  formatFileSize,
  optimizeImageForOcr,
} from "@/lib/image";

type ActiveTab = "extract" | "list" | "trash" | "assistant";

interface BannerMessage {
  type: "success" | "error";
  text: string;
}

const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

function buildQueryString(
  filters: ParticipantFilters,
  isAdmin: boolean,
  isTrash = false
): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.gender) params.set("gender", filters.gender);
  if (filters.residenceArea) params.set("residenceArea", filters.residenceArea);
  if (filters.consentGiven) params.set("consentGiven", filters.consentGiven);
  if (isAdmin && filters.scope === "mine") params.set("scope", "mine");
  if (isTrash) params.set("trash", "true");
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

interface ExtractionDashboardProps {
  initialTab?: ActiveTab;
  basePath?: "/admin" | "/author";
  userEmail?: string | null;
  userFirstName?: string | null;
  userLastName?: string | null;
  userRole?: Role;
}

export function ExtractionDashboard({
  initialTab = "extract",
  basePath,
  userEmail,
  userFirstName,
  userLastName,
  userRole = "AUTHOR",
}: ExtractionDashboardProps) {
  const isAdmin = userRole === "ADMIN";
  const [activeTab, setActiveTab] = React.useState<ActiveTab>(initialTab);
  const [participants, setParticipants] = React.useState<ParticipantDTO[]>([]);
  const [activeCount, setActiveCount] = React.useState(0);
  const [trashCount, setTrashCount] = React.useState(0);
  const [isLoadingList, setIsLoadingList] = React.useState(true);
  const [filters, setFilters] = React.useState<ParticipantFilters>({
    q: "",
    gender: "",
    residenceArea: "",
    consentGiven: "",
    scope: isAdmin ? "all" : "mine",
  });

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [extractPhase, setExtractPhase] = React.useState<
    "idle" | "optimizing" | "extracting"
  >("idle");
  const [extractSeconds, setExtractSeconds] = React.useState(0);
  const [reviewRows, setReviewRows] = React.useState<ReviewRow[] | null>(null);
  const isExtracting = extractPhase !== "idle";

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingParticipant, setEditingParticipant] =
    React.useState<ParticipantDTO | null>(null);
  const [banner, setBanner] = React.useState<BannerMessage | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  React.useEffect(() => {
    if (!isExtracting) return;
    const timer = setInterval(() => {
      setExtractSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isExtracting]);

  const isTrashTab = activeTab === "trash";
  const exportQueryString = React.useMemo(
    () => buildQueryString(filters, isAdmin, false),
    [filters, isAdmin]
  );
  const apiQueryString = React.useMemo(
    () => buildQueryString(filters, isAdmin, isTrashTab),
    [filters, isAdmin, isTrashTab]
  );
  const exportHref = `/api/participants/export${exportQueryString}`;

  const fetchParticipants = React.useCallback(async () => {
    setIsLoadingList(true);
    try {
      const response = await fetch(`/api/participants${apiQueryString}`, {
        cache: "no-store",
      });
      const data = await readApiJson<{
        participants?: ParticipantDTO[];
        activeCount?: number;
        trashCount?: number;
        error?: string;
      }>(response, "Impossible de charger la liste.");
      setParticipants(data.participants ?? []);
      setActiveCount(data.activeCount ?? data.participants?.length ?? 0);
      setTrashCount(data.trashCount ?? 0);
    } catch (err) {
      setBanner({
        type: "error",
        text: toUserErrorMessage(
          err,
          "Impossible de charger les participants."
        ),
      });
    } finally {
      setIsLoadingList(false);
    }
  }, [apiQueryString]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void fetchParticipants();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchParticipants]);

  function handleSelectFile(file: File | null) {
    if (!file) return;
    if (!ACCEPTED_MIME_TYPES.has(file.type)) {
      setBanner({
        type: "error",
        text: "Format non pris en charge. Utilisez JPEG, PNG, WebP ou PDF.",
      });
      return;
    }
    if (file.type === "application/pdf" && file.size > MAX_UPLOAD_BYTES) {
      setBanner({
        type: "error",
        text: "Ce PDF dépasse la limite de 4 Mo. Compressez-le ou importez une image de la fiche.",
      });
      return;
    }
    if (file.type.startsWith("image/") && file.size > MAX_RAW_IMAGE_BYTES) {
      setBanner({
        type: "error",
        text: "Cette image dépasse 20 Mo. Veuillez choisir un fichier plus léger.",
      });
      return;
    }
    setBanner(null);
    setSelectedFile(file);
    setPreviewUrl(
      file.type === "application/pdf" ? null : URL.createObjectURL(file)
    );
    setReviewRows(null);
  }

  async function handleExtract() {
    if (!selectedFile) return;
    const startedAt = performance.now();
    setExtractSeconds(0);
    setBanner(null);

    try {
      let uploadFile = selectedFile;
      if (selectedFile.type.startsWith("image/")) {
        setExtractPhase("optimizing");
        const optimized = await optimizeImageForOcr(selectedFile);
        uploadFile = optimized.file;
      }

      if (uploadFile.size > MAX_UPLOAD_BYTES) {
        throw new Error(
          "Le fichier reste supérieur à 4 Mo après optimisation. Essayez une image moins lourde."
        );
      }

      setExtractPhase("extracting");
      const formData = new FormData();
      formData.append("file", uploadFile);

      const response = await fetchWithTimeout(
        "/api/extract",
        {
          method: "POST",
          body: formData,
        },
        60000
      );

      const data = await readApiJson<{
        participants?: ExtractedParticipant[];
        error?: string;
      }>(response, "Erreur lors de l'extraction.");

      const extracted = data.participants ?? [];
      if (extracted.length === 0) {
        setBanner({
          type: "error",
          text: "Aucun participant n'a été détecté sur ce document.",
        });
        return;
      }

      const elapsedSec = ((performance.now() - startedAt) / 1000)
        .toFixed(1)
        .replace(".", ",");

      setReviewRows(
        extracted.map((item) => ({
          ...item,
          localId: crypto.randomUUID(),
        }))
      );
      setBanner({
        type: "success",
        text: `${extracted.length} participant(s) extrait(s) en ${elapsedSec} s. Vérifiez les données puis enregistrez.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: toUserErrorMessage(err, "Impossible d'analyser la fiche."),
      });
    } finally {
      setExtractPhase("idle");
      setExtractSeconds(0);
    }
  }

  function resetExtraction() {
    setSelectedFile(null);
    setPreviewUrl(null);
    setReviewRows(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  const femaleCount = participants.filter((p) => p.gender === "FEMALE").length;
  const maleCount = participants.filter((p) => p.gender === "MALE").length;
  const consentCount = participants.filter((p) => p.consentGiven === true).length;
  const signedCount = participants.filter((p) => p.hasSigned).length;

  const headerMeta: Record<ActiveTab, { title: string; subtitle: string }> = {
    extract: {
      title: "Extraire une fiche",
      subtitle:
        "Numérisez une fiche papier avec Gemini et vérifiez les données.",
    },
    list: {
      title: "Participants enregistrés",
      subtitle: "Consultez, filtrez, modifiez et exportez vos participants.",
    },
    trash: {
      title: "Corbeille",
      subtitle: "Restaurez un participant ou supprimez-le définitivement.",
    },
    assistant: {
      title: "Assistant IA",
      subtitle:
        "Posez des questions sur vos participants, les statistiques ou l'utilisation de l'outil.",
    },
  };

  return (
    <AppSidebarShell
      activeNav={activeTab}
      basePath={basePath}
      onSelectDashboardTab={setActiveTab}
      activeCount={activeCount}
      trashCount={trashCount}
      userEmail={userEmail}
      userFirstName={userFirstName}
      userLastName={userLastName}
      userRole={userRole}
      title={headerMeta[activeTab].title}
      subtitle={headerMeta[activeTab].subtitle}
      fullHeight={activeTab === "assistant"}
      headerActions={
        activeTab === "assistant" ? undefined : (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingParticipant(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" />
              Ajouter
            </Button>
            <Button
              size="sm"
              nativeButton={false}
              render={<a href={exportHref} download />}
            >
              <Download className="size-4" />
              Exporter Excel
            </Button>
          </>
        )
      }
    >
      {!isTrashTab && activeTab !== "assistant" && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card size="sm">
            <CardHeader>
              <CardDescription>Total participants</CardDescription>
              <CardTitle className="text-2xl">{activeCount}</CardTitle>
              <Users className="col-start-2 row-span-2 row-start-1 size-5 self-center text-muted-foreground" />
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Répartition Femmes / Hommes</CardDescription>
              <CardTitle className="text-2xl">
                {femaleCount} F / {maleCount} H
              </CardTitle>
              <FileSpreadsheet className="col-start-2 row-span-2 row-start-1 size-5 self-center text-muted-foreground" />
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Consentements accordés</CardDescription>
              <CardTitle className="text-2xl">{consentCount}</CardTitle>
              <ShieldCheck className="col-start-2 row-span-2 row-start-1 size-5 self-center text-emerald-600 dark:text-emerald-400" />
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Émargements signés</CardDescription>
              <CardTitle className="text-2xl">{signedCount}</CardTitle>
              <PenLine className="col-start-2 row-span-2 row-start-1 size-5 self-center text-sky-600 dark:text-sky-400" />
            </CardHeader>
          </Card>
        </section>
      )}

      {banner && (
        <div
          role="status"
          className={
            banner.type === "success"
              ? "flex shrink-0 items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200"
              : "flex shrink-0 items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          }
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" && (
              <CheckCircle2 className="size-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setBanner(null)}
            aria-label="Fermer la notification"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

        {activeTab === "extract" ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Importer une fiche de présence</CardTitle>
                <CardDescription>
                  Déposez une photo ou un scan (JPEG, PNG, WebP optimisés
                  automatiquement, ou PDF max 4 Mo) pour extraire rapidement la
                  liste des participants.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) =>
                    handleSelectFile(e.target.files?.[0] ?? null)
                  }
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleSelectFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                    isDragging
                      ? "border-primary bg-primary/5"
                      : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30"
                  }`}
                >
                  <FileUp className="size-8 text-muted-foreground" />
                  <p className="text-sm font-medium">
                    Glissez-déposez votre fiche ici ou cliquez pour choisir un
                    fichier
                  </p>
                  <p className="text-xs text-muted-foreground">
                    JPEG, PNG, WebP (optimisés automatiquement) ou PDF (max 4 Mo)
                  </p>
                </div>

                {selectedFile && (
                  <div className="space-y-2 rounded-xl border bg-muted/30 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-sm">
                        <FileText className="size-4 text-primary" />
                        <span className="font-medium">{selectedFile.name}</span>
                        <Badge variant="outline">
                          {formatFileSize(selectedFile.size)}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={resetExtraction}
                          disabled={isExtracting}
                        >
                          Retirer
                        </Button>
                        <Button
                          type="button"
                          onClick={handleExtract}
                          disabled={isExtracting}
                        >
                          {isExtracting ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Sparkles className="size-4" />
                          )}
                          {extractPhase === "optimizing"
                            ? "Optimisation…"
                            : extractPhase === "extracting"
                              ? `Analyse OCR… (${extractSeconds} s)`
                              : "Extraire les données"}
                        </Button>
                      </div>
                    </div>

                    {isExtracting && (
                      <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full w-full animate-pulse rounded-full bg-primary/70" />
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {reviewRows && (
              <ReviewTable
                rows={reviewRows}
                previewUrl={previewUrl}
                isPdf={selectedFile?.type === "application/pdf"}
                fileName={selectedFile?.name ?? null}
                onChangeRows={(updater) =>
                  setReviewRows((prev) =>
                    typeof updater === "function" ? updater(prev ?? []) : updater
                  )
                }
                onReset={resetExtraction}
                onSaved={async (count) => {
                  resetExtraction();
                  setActiveTab("list");
                  setBanner({
                    type: "success",
                    text: `${count} participant(s) enregistré(s) dans la base de données.`,
                  });
                  await fetchParticipants();
                }}
              />
            )}
          </div>
        ) : activeTab === "assistant" ? (
          <AssistantChat
            isAdmin={isAdmin}
            scope={filters.scope}
            onScopeChange={(scope) =>
              setFilters((prev) => ({ ...prev, scope }))
            }
            activeCount={activeCount}
            userFirstName={userFirstName}
          />
        ) : (
          <ParticipantsTable
            participants={participants}
            isLoading={isLoadingList}
            filters={filters}
            onFiltersChange={setFilters}
            totalCount={isTrashTab ? trashCount : activeCount}
            exportHref={exportHref}
            isAdmin={isAdmin}
            canDelete={true}
            isTrash={isTrashTab}
            onEdit={(participant) => {
              setEditingParticipant(participant);
              setDialogOpen(true);
            }}
            onDeleted={async () => {
              setBanner({
                type: "success",
                text: "Participant déplacé dans la corbeille.",
              });
              await fetchParticipants();
            }}
            onRestored={async () => {
              setBanner({
                type: "success",
                text: "Participant restauré.",
              });
              await fetchParticipants();
            }}
            onPermanentDeleted={async () => {
              setBanner({
                type: "success",
                text: "Participant supprimé définitivement.",
              });
              await fetchParticipants();
            }}
            onDeletedAll={async (count) => {
              setBanner({
                type: "success",
                text: `${count} participant(s) déplacé(s) dans la corbeille.`,
              });
              await fetchParticipants();
            }}
            onEmptiedTrash={async (count) => {
              setBanner({
                type: "success",
                text: `${count} participant(s) supprimé(s) définitivement de la corbeille.`,
              });
              await fetchParticipants();
            }}
          />
        )}
      <ParticipantDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        participant={editingParticipant}
        onSaved={async (message) => {
          setBanner({ type: "success", text: message });
          await fetchParticipants();
        }}
      />
    </AppSidebarShell>
  );
}
