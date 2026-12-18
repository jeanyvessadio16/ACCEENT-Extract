"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  LogOut,
  PenLine,
  Plus,
  ScanText,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ParticipantDialog } from "@/components/participant-dialog";
import {
  ParticipantsTable,
  type ParticipantFilters,
} from "@/components/participants-table";
import { ReviewTable, type ReviewRow } from "@/components/review-table";
import type { Role } from "@/generated/prisma/client";
import { formatUserDisplayName } from "@/lib/supabase/config";
import type {
  ExtractedParticipant,
  ParticipantDTO,
} from "@/lib/schemas/participant";

type ActiveTab = "extract" | "list" | "trash";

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
  userEmail?: string | null;
  userFirstName?: string | null;
  userLastName?: string | null;
  userRole?: Role;
}

export function ExtractionDashboard({
  initialTab = "extract",
  userEmail,
  userFirstName,
  userLastName,
  userRole = "AUTHOR",
}: ExtractionDashboardProps) {
  const isAdmin = userRole === "ADMIN";
  const displayUser = formatUserDisplayName({
    firstName: userFirstName,
    lastName: userLastName,
    email: userEmail,
  });
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<ActiveTab>(initialTab);
  const [isSigningOut, setIsSigningOut] = React.useState(false);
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
  const [isExtracting, setIsExtracting] = React.useState(false);
  const [reviewRows, setReviewRows] = React.useState<ReviewRow[] | null>(null);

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
      const data = (await response.json()) as {
        participants?: ParticipantDTO[];
        activeCount?: number;
        trashCount?: number;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Impossible de charger la liste.");
      }
      setParticipants(data.participants ?? []);
      setActiveCount(data.activeCount ?? data.participants?.length ?? 0);
      setTrashCount(data.trashCount ?? 0);
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Impossible de charger les participants.",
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
    setBanner(null);
    setSelectedFile(file);
    setPreviewUrl(
      file.type === "application/pdf" ? null : URL.createObjectURL(file)
    );
    setReviewRows(null);
  }

  async function handleExtract() {
    if (!selectedFile) return;
    setIsExtracting(true);
    setBanner(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const response = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json()) as {
        participants?: ExtractedParticipant[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Erreur lors de l'extraction.");
      }

      const extracted = data.participants ?? [];
      if (extracted.length === 0) {
        setBanner({
          type: "error",
          text: "Aucun participant n'a été détecté sur ce document.",
        });
        return;
      }

      setReviewRows(
        extracted.map((item) => ({
          ...item,
          localId: crypto.randomUUID(),
        }))
      );
      setBanner({
        type: "success",
        text: `${extracted.length} participant(s) extrait(s). Vérifiez les données puis enregistrez.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Impossible d'analyser la fiche.",
      });
    } finally {
      setIsExtracting(false);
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

  return (
    <div className="min-h-screen bg-muted/20">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-3 transition-opacity hover:opacity-85"
          >
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ScanText className="size-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">
                ACCEENT — Extraction des fiches
              </h1>
              <p className="text-xs text-muted-foreground">
                Numérisation OCR par Gemini, validation et export Excel des
                participants
              </p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {displayUser && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Badge
                  variant="outline"
                  className="max-w-48 truncate"
                  title={userEmail ?? displayUser}
                >
                  {displayUser}
                </Badge>
                <Badge
                  variant={isAdmin ? "default" : "secondary"}
                >
                  {isAdmin ? "Admin" : "Auteur"}
                </Badge>
              </div>
            )}
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/admin/users" />}
              >
                <Shield className="size-4" />
                Utilisateurs
              </Button>
            )}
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
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSigningOut}
              onClick={async () => {
                setIsSigningOut(true);
                try {
                  await fetch("/auth/signout", { method: "POST" });
                } finally {
                  router.push("/login");
                  router.refresh();
                }
              }}
            >
              {isSigningOut ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogOut className="size-4" />
              )}
              <span className="hidden sm:inline">Déconnexion</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card size="sm">
            <CardHeader>
              <CardDescription>Total participants</CardDescription>
              <CardTitle className="text-2xl">{participants.length}</CardTitle>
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

        {banner && (
          <div
            role="status"
            className={
              banner.type === "success"
                ? "flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200"
                : "flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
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

        <div className="inline-flex rounded-xl border bg-background p-1">
          <Button
            type="button"
            size="sm"
            variant={activeTab === "extract" ? "default" : "ghost"}
            onClick={() => setActiveTab("extract")}
          >
            <Sparkles className="size-4" />
            Extraire une fiche
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === "list" ? "default" : "ghost"}
            onClick={() => setActiveTab("list")}
          >
            <Users className="size-4" />
            Participants enregistrés
              <Badge
                variant={activeTab === "list" ? "secondary" : "outline"}
                className="ml-1"
              >
                {activeCount}
              </Badge>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === "trash" ? "default" : "ghost"}
            onClick={() => setActiveTab("trash")}
          >
            <Trash2 className="size-4" />
            Corbeille
            <Badge
              variant={activeTab === "trash" ? "secondary" : "outline"}
              className="ml-1"
            >
              {trashCount}
            </Badge>
          </Button>
        </div>

        {activeTab === "extract" ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Importer une fiche de présence</CardTitle>
                <CardDescription>
                  Déposez une photo ou un scan (JPEG, PNG, WebP ou PDF, max
                  15 Mo) pour extraire automatiquement la liste des
                  participants.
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
                    JPEG, PNG, WebP ou PDF • Jusqu&apos;à 15 Mo
                  </p>
                </div>

                {selectedFile && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-3">
                    <div className="flex items-center gap-2.5 text-sm">
                      <FileText className="size-4 text-primary" />
                      <span className="font-medium">{selectedFile.name}</span>
                      <Badge variant="outline">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} Mo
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
                        {isExtracting
                          ? "Extraction en cours..."
                          : "Extraire les données"}
                      </Button>
                    </div>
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
        ) : (
          <ParticipantsTable
            participants={participants}
            isLoading={isLoadingList}
            filters={filters}
            onFiltersChange={setFilters}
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
            onEmptiedTrash={async (count) => {
              setBanner({
                type: "success",
                text: `${count} participant(s) supprimé(s) définitivement de la corbeille.`,
              });
              await fetchParticipants();
            }}
          />
        )}
      </main>

      <ParticipantDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        participant={editingParticipant}
        onSaved={async (message) => {
          setBanner({ type: "success", text: message });
          await fetchParticipants();
        }}
      />
    </div>
  );
}
