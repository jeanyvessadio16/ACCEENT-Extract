"use client";

import * as React from "react";
import {
  AlertTriangle,
  Download,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Users,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NATIVE_SELECT_CLASS } from "@/components/shared/form-styles";
import {
  GENDER_LABELS,
  RESIDENCE_LABELS,
  formatSessionLabel,
  type ParticipantDTO,
  type ParticipantPaginationDTO,
  type SessionSummaryDTO,
} from "@/features/participants/schemas";
import { readApiJson, toUserErrorMessage } from "@/lib/http";
import { formatUserDisplayName } from "@/lib/supabase/config";

export interface ParticipantFilters {
  q: string;
  gender: string;
  residenceArea: string;
  consentGiven: string;
  sessionId: string;
  duplicatesOnly: boolean;
  scope: "all" | "mine";
}

interface ParticipantsTableProps {
  participants: ParticipantDTO[];
  isLoading: boolean;
  filters: ParticipantFilters;
  onFiltersChange: React.Dispatch<React.SetStateAction<ParticipantFilters>>;
  sessions: SessionSummaryDTO[];
  pagination: ParticipantPaginationDTO;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  duplicateCount: number;
  onEdit: (participant: ParticipantDTO) => void;
  onDeleted: () => Promise<void> | void;
  onRestored?: () => Promise<void> | void;
  onPermanentDeleted?: () => Promise<void> | void;
  onDeletedAll?: (count: number) => Promise<void> | void;
  onEmptiedTrash?: (count: number) => Promise<void> | void;
  totalCount?: number;
  exportHref: string;
  isAdmin?: boolean;
  canDelete?: boolean;
  isTrash?: boolean;
}

function YesNoBadge({ value }: { value: boolean | null }) {
  if (value === true) {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      >
        Oui
      </Badge>
    );
  }
  if (value === false) {
    return <Badge variant="secondary">Non</Badge>;
  }
  return <span className="text-muted-foreground">—</span>;
}

export function ParticipantsTable({
  participants,
  isLoading,
  filters,
  onFiltersChange,
  sessions,
  pagination,
  onPageChange,
  onPageSizeChange,
  duplicateCount,
  onEdit,
  onDeleted,
  onRestored,
  onPermanentDeleted,
  onDeletedAll,
  onEmptiedTrash,
  totalCount,
  exportHref,
  isAdmin = false,
  canDelete = true,
  isTrash = false,
}: ParticipantsTableProps) {
  const [deleteTarget, setDeleteTarget] = React.useState<ParticipantDTO | null>(
    null
  );
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const [restoringId, setRestoringId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const [emptyOpen, setEmptyOpen] = React.useState(false);
  const [emptyConfirmText, setEmptyConfirmText] = React.useState("");
  const [isEmptying, setIsEmptying] = React.useState(false);
  const [emptyError, setEmptyError] = React.useState<string | null>(null);

  const [deleteAllOpen, setDeleteAllOpen] = React.useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = React.useState("");
  const [isDeletingAll, setIsDeletingAll] = React.useState(false);
  const [deleteAllError, setDeleteAllError] = React.useState<string | null>(
    null
  );

  const showOwnerColumn = isAdmin && filters.scope !== "mine";
  const isMineScope = filters.scope === "mine";
  const bulkActiveCount = totalCount ?? participants.length;

  const hasActiveFilters =
    filters.q.trim().length > 0 ||
    filters.gender.length > 0 ||
    filters.residenceArea.length > 0 ||
    filters.consentGiven.length > 0 ||
    filters.sessionId.length > 0 ||
    filters.duplicatesOnly;

  async function confirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const endpoint = isTrash
        ? `/api/participants/${deleteTarget.id}?permanent=true`
        : `/api/participants/${deleteTarget.id}`;

      const response = await fetch(endpoint, { method: "DELETE" });
      await readApiJson<{ error?: string }>(
        response,
        "Suppression impossible."
      );

      setDeleteTarget(null);
      if (isTrash) {
        await onPermanentDeleted?.();
      } else {
        await onDeleted();
      }
    } catch (err) {
      setDeleteError(
        toUserErrorMessage(err, "Erreur lors de la suppression.")
      );
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleRestore(participant: ParticipantDTO) {
    setRestoringId(participant.id);
    setActionError(null);
    try {
      const response = await fetch(
        `/api/participants/${participant.id}/restore`,
        { method: "POST" }
      );
      await readApiJson<{ error?: string }>(
        response,
        "Restauration impossible."
      );
      await onRestored?.();
    } catch (err) {
      setActionError(
        toUserErrorMessage(err, "Erreur lors de la restauration.")
      );
    } finally {
      setRestoringId(null);
    }
  }

  async function confirmEmptyTrash() {
    if (emptyConfirmText.trim().toUpperCase() !== "VIDER") {
      setEmptyError("Veuillez taper VIDER pour confirmer.");
      return;
    }

    setIsEmptying(true);
    setEmptyError(null);
    try {
      const scopeQuery =
        isAdmin && filters.scope === "mine" ? "?scope=mine" : "";
      const response = await fetch(`/api/participants${scopeQuery}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "VIDER" }),
      });

      const data = await readApiJson<{
        deletedCount?: number;
        error?: string;
      }>(response, "Impossible de vider la corbeille.");

      setEmptyOpen(false);
      setEmptyConfirmText("");
      await onEmptiedTrash?.(data.deletedCount ?? participants.length);
    } catch (err) {
      setEmptyError(toUserErrorMessage(err, "Erreur lors du vidage."));
    } finally {
      setIsEmptying(false);
    }
  }

  async function confirmDeleteAll() {
    if (deleteAllConfirmText.trim().toUpperCase() !== "SUPPRIMER") {
      setDeleteAllError("Veuillez taper SUPPRIMER pour confirmer.");
      return;
    }

    setIsDeletingAll(true);
    setDeleteAllError(null);
    try {
      const response = await fetch("/api/participants?scope=mine", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "SUPPRIMER" }),
      });

      const data = await readApiJson<{
        deletedCount?: number;
        error?: string;
      }>(response, "Impossible de supprimer les participants.");

      setDeleteAllOpen(false);
      setDeleteAllConfirmText("");
      await onDeletedAll?.(data.deletedCount ?? bulkActiveCount);
    } catch (err) {
      setDeleteAllError(
        toUserErrorMessage(err, "Erreur lors de la suppression.")
      );
    } finally {
      setIsDeletingAll(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="border-b">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CardTitle>
                {isTrash ? "Corbeille" : "Participants enregistrés"}
              </CardTitle>
              <Badge variant="secondary">{pagination.total}</Badge>
            </div>
            <CardDescription>
              {isTrash
                ? "Les éléments mis à la corbeille sont masqués de la liste active et des exports Excel. Vous pouvez les restaurer ou les supprimer définitivement."
                : isAdmin
                  ? "Consultez tous les participants ou uniquement les vôtres, modifiez, mettez à la corbeille ou exportez vers Excel."
                  : "Gérez votre espace indépendant : recherchez, modifiez, mettez à la corbeille ou exportez vos participants vers Excel."}
            </CardDescription>
          </div>
          <CardAction className="flex flex-wrap items-center justify-end gap-2">
            {isTrash ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isLoading || participants.length === 0 || isEmptying}
                onClick={() => {
                  setEmptyConfirmText("");
                  setEmptyError(null);
                  setEmptyOpen(true);
                }}
              >
                <Trash2 className="size-4" />
                Vider la corbeille
              </Button>
            ) : (
              <>
                {isAdmin && canDelete && isMineScope && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={
                      isLoading || bulkActiveCount === 0 || isDeletingAll
                    }
                    onClick={() => {
                      setDeleteAllConfirmText("");
                      setDeleteAllError(null);
                      setDeleteAllOpen(true);
                    }}
                  >
                    <Trash2 className="size-4" />
                    Supprimer tous les participants
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<a href={exportHref} download />}
                >
                  <Download className="size-4" />
                  Exporter (.xlsx)
                </Button>
              </>
            )}
          </CardAction>
        </CardHeader>

        <CardContent className="space-y-4">
          {actionError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span>{actionError}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setActionError(null)}
                aria-label="Fermer l'erreur"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <div className="inline-flex rounded-lg border bg-muted/30 p-0.5">
                <Button
                  type="button"
                  size="xs"
                  variant={filters.scope === "all" ? "default" : "ghost"}
                  onClick={() =>
                    onFiltersChange((prev) => ({ ...prev, scope: "all" }))
                  }
                >
                  Tous les participants
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={filters.scope === "mine" ? "default" : "ghost"}
                  onClick={() =>
                    onFiltersChange((prev) => ({ ...prev, scope: "mine" }))
                  }
                >
                  Mes participants
                </Button>
              </div>
            )}

            {!isTrash && (duplicateCount > 0 || filters.duplicatesOnly) && (
              <Button
                type="button"
                size="xs"
                variant={filters.duplicatesOnly ? "default" : "outline"}
                onClick={() =>
                  onFiltersChange((prev) => ({
                    ...prev,
                    duplicatesOnly: !prev.duplicatesOnly,
                  }))
                }
                className={
                  filters.duplicatesOnly
                    ? undefined
                    : "border-orange-500/40 text-orange-700 hover:bg-orange-500/10 dark:text-orange-300"
                }
              >
                <AlertTriangle className="size-3.5" />
                Doublons ({duplicateCount})
              </Button>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_140px_140px_160px_190px_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Rechercher par nom, téléphone ou e-mail"
                value={filters.q}
                onChange={(e) =>
                  onFiltersChange((prev) => ({ ...prev, q: e.target.value }))
                }
                placeholder="Rechercher nom, téléphone, e-mail..."
                className="pl-8"
              />
            </div>

            <select
              aria-label="Filtrer par sexe"
              value={filters.gender}
              onChange={(e) =>
                onFiltersChange((prev) => ({ ...prev, gender: e.target.value }))
              }
              className={NATIVE_SELECT_CLASS}
            >
              <option value="">Tous les sexes</option>
              <option value="MALE">Homme</option>
              <option value="FEMALE">Femme</option>
            </select>

            <select
              aria-label="Filtrer par milieu de résidence"
              value={filters.residenceArea}
              onChange={(e) =>
                onFiltersChange((prev) => ({
                  ...prev,
                  residenceArea: e.target.value,
                }))
              }
              className={NATIVE_SELECT_CLASS}
            >
              <option value="">Tous les milieux</option>
              <option value="URBAN">Urbain</option>
              <option value="RURAL">Rural</option>
            </select>

            <select
              aria-label="Filtrer par consentement"
              value={filters.consentGiven}
              onChange={(e) =>
                onFiltersChange((prev) => ({
                  ...prev,
                  consentGiven: e.target.value,
                }))
              }
              className={NATIVE_SELECT_CLASS}
            >
              <option value="">Tous consentements</option>
              <option value="true">Consentement : Oui</option>
              <option value="false">Consentement : Non</option>
              <option value="null">Non renseigné</option>
            </select>

            <select
              aria-label="Filtrer par session"
              value={filters.sessionId}
              onChange={(e) =>
                onFiltersChange((prev) => ({
                  ...prev,
                  sessionId: e.target.value,
                }))
              }
              className={NATIVE_SELECT_CLASS}
            >
              <option value="">Toutes les sessions</option>
              <option value="none">Sans session</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatSessionLabel(s)}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onFiltersChange({
                    q: "",
                    gender: "",
                    residenceArea: "",
                    consentGiven: "",
                    sessionId: "",
                    duplicatesOnly: false,
                    scope: isAdmin ? "all" : "mine",
                  })
                }
              >
                <RotateCcw className="size-4" />
                Réinitialiser
              </Button>
            )}
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {isTrash
                ? "Chargement de la corbeille..."
                : "Chargement des participants..."}
            </div>
          ) : participants.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-12 text-center">
              {isTrash ? (
                <Trash2 className="size-8 text-muted-foreground/60" />
              ) : (
                <Users className="size-8 text-muted-foreground/60" />
              )}
              <p className="text-sm font-medium">
                {hasActiveFilters
                  ? "Aucun participant ne correspond à vos filtres."
                  : isTrash
                    ? "La corbeille est vide."
                    : "Aucun participant enregistré pour le moment."}
              </p>
              <p className="text-xs text-muted-foreground">
                {hasActiveFilters
                  ? "Essayez d'élargir ou de réinitialiser les critères de recherche."
                  : isTrash
                    ? "Les participants mis à la corbeille apparaîtront ici."
                    : "Importez une fiche de présence pour démarrer l'extraction."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-10 text-center">N°</TableHead>
                    <TableHead>Prénom / Nom</TableHead>
                    <TableHead>Téléphone</TableHead>
                    <TableHead>Sexe</TableHead>
                    <TableHead>Âge</TableHead>
                    <TableHead>Handicap</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Milieu</TableHead>
                    <TableHead>Consentement</TableHead>
                    <TableHead>Émargement</TableHead>
                    <TableHead>Session</TableHead>
                    {showOwnerColumn && <TableHead>Ajouté par</TableHead>}
                    {isTrash && <TableHead>Supprimé le</TableHead>}
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {participants.map((p, index) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-center text-xs text-muted-foreground">
                        {(pagination.page - 1) * pagination.pageSize + index + 1}
                      </TableCell>
                      <TableCell className="font-medium">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{p.fullName}</span>
                          {!isTrash &&
                            p.duplicateReasons &&
                            p.duplicateReasons.length > 0 && (
                              <Badge
                                variant="outline"
                                className="border-orange-500/40 bg-orange-500/10 text-[10px] text-orange-700 dark:text-orange-300"
                              >
                                Doublon (
                                {p.duplicateReasons
                                  .map((r) => (r === "phone" ? "Tél." : "E-mail"))
                                  .join(", ")}
                                )
                              </Badge>
                            )}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {p.phone ?? "—"}
                      </TableCell>
                      <TableCell>
                        {p.gender ? (
                          <Badge variant="outline">
                            {GENDER_LABELS[p.gender]}
                          </Badge>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{p.age ?? "—"}</TableCell>
                      <TableCell>
                        <YesNoBadge value={p.hasDisability} />
                      </TableCell>
                      <TableCell className="text-xs">
                        {p.email ?? "—"}
                      </TableCell>
                      <TableCell>
                        {p.residenceArea
                          ? RESIDENCE_LABELS[p.residenceArea]
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <YesNoBadge value={p.consentGiven} />
                      </TableCell>
                      <TableCell>
                        {p.hasSigned ? (
                          <Badge
                            variant="outline"
                            className="border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          >
                            Signé
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Non signé</Badge>
                        )}
                      </TableCell>
                      <TableCell className="max-w-44 truncate text-xs text-muted-foreground">
                        {p.session ? formatSessionLabel(p.session) : "—"}
                      </TableCell>
                      {showOwnerColumn && (
                        <TableCell className="text-xs text-muted-foreground">
                          {p.user ? (formatUserDisplayName(p.user) ?? "—") : "—"}
                        </TableCell>
                      )}
                      {isTrash && (
                        <TableCell className="text-xs text-muted-foreground">
                          {p.deletedAt
                            ? new Date(p.deletedAt).toLocaleDateString("fr-FR")
                            : "—"}
                        </TableCell>
                      )}
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          {isTrash ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={restoringId === p.id}
                              onClick={() => void handleRestore(p)}
                              aria-label={`Restaurer ${p.fullName}`}
                            >
                              {restoringId === p.id ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <RotateCcw className="size-4" />
                              )}
                              Restaurer
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => onEdit(p)}
                              aria-label={`Modifier ${p.fullName}`}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          )}

                          {canDelete && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(p);
                              }}
                              aria-label={
                                isTrash
                                  ? `Supprimer définitivement ${p.fullName}`
                                  : `Mettre ${p.fullName} à la corbeille`
                              }
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {pagination.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground">
              <span>
                Affichage{" "}
                <strong className="font-medium text-foreground">
                  {(pagination.page - 1) * pagination.pageSize + 1}
                </strong>
                –
                <strong className="font-medium text-foreground">
                  {Math.min(
                    pagination.page * pagination.pageSize,
                    pagination.total
                  )}
                </strong>{" "}
                sur{" "}
                <strong className="font-medium text-foreground">
                  {pagination.total}
                </strong>
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Nombre de lignes par page"
                  value={pagination.pageSize}
                  onChange={(e) =>
                    onPageSizeChange(Number.parseInt(e.target.value, 10))
                  }
                  className={`${NATIVE_SELECT_CLASS} h-7 w-auto text-xs`}
                >
                  <option value={10}>10 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                </select>

                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={pagination.page <= 1 || isLoading}
                  onClick={() => onPageChange(pagination.page - 1)}
                >
                  Précédent
                </Button>
                <span className="px-1 font-medium text-foreground">
                  Page {pagination.page} / {pagination.totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={
                    pagination.page >= pagination.totalPages || isLoading
                  }
                  onClick={() => onPageChange(pagination.page + 1)}
                >
                  Suivant
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Single soft-delete or permanent-delete confirmation */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isTrash
                ? "Supprimer définitivement ?"
                : "Mettre à la corbeille ?"}
            </DialogTitle>
            <DialogDescription>
              {isTrash
                ? "Cette action est irréversible et supprimera définitivement "
                : "Ce participant sera déplacé dans la corbeille (vous pourrez le restaurer ultérieurement) : "}
              <span className="font-medium text-foreground">
                {deleteTarget?.fullName}
              </span>
              {(deleteTarget?.phone || deleteTarget?.email) && (
                <span>
                  {" "}
                  (
                  {[deleteTarget.phone, deleteTarget.email]
                    .filter(Boolean)
                    .join(" • ")}
                  )
                </span>
              )}
              .
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {deleteError}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDelete}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="size-4 animate-spin" />}
              {isTrash ? "Supprimer définitivement" : "Mettre à la corbeille"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Empty trash confirmation */}
      <Dialog
        open={emptyOpen}
        onOpenChange={(open) => {
          if (!open && !isEmptying) setEmptyOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5 shrink-0" />
              Vider la corbeille ?
            </DialogTitle>
            <DialogDescription>
              Vous allez supprimer définitivement{" "}
              <span className="font-medium text-foreground">
                {participants.length} participant(s)
              </span>{" "}
              de la base de données PostgreSQL. Cette action est irréversible.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {emptyError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {emptyError}
              </div>
            )}
            <Label htmlFor="empty-trash-confirm">
              Tapez <span className="font-mono font-semibold">VIDER</span> pour
              confirmer
            </Label>
            <Input
              id="empty-trash-confirm"
              value={emptyConfirmText}
              onChange={(e) => {
                setEmptyConfirmText(e.target.value);
                setEmptyError(null);
              }}
              placeholder="VIDER"
              autoComplete="off"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEmptyOpen(false)}
              disabled={isEmptying}
            >
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmEmptyTrash}
              disabled={
                isEmptying || emptyConfirmText.trim().toUpperCase() !== "VIDER"
              }
            >
              {isEmptying && <Loader2 className="size-4 animate-spin" />}
              Vider la corbeille
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk soft-delete active participants confirmation (ADMIN) */}
      <Dialog
        open={deleteAllOpen}
        onOpenChange={(open) => {
          if (!open && !isDeletingAll) setDeleteAllOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5 shrink-0" />
              Supprimer tous vos participants ?
            </DialogTitle>
            <DialogDescription>
              Vous allez déplacer vos{" "}
              <span className="font-medium text-foreground">
                {bulkActiveCount} participant(s)
              </span>{" "}
              actif(s) dans la corbeille. Vous pourrez les restaurer
              ultérieurement depuis la corbeille. Les participants des autres
              utilisateurs ne seront pas affectés.
            </DialogDescription>
          </DialogHeader>

          {hasActiveFilters && bulkActiveCount !== participants.length && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Attention : des filtres sont actifs ({participants.length}{" "}
              affiché(s)), mais les {bulkActiveCount} participant(s) de cette
              vue seront déplacés dans la corbeille.
            </div>
          )}

          <div className="space-y-2">
            {deleteAllError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {deleteAllError}
              </div>
            )}
            <Label htmlFor="delete-all-participants-confirm">
              Tapez{" "}
              <span className="font-mono font-semibold">SUPPRIMER</span> pour
              confirmer
            </Label>
            <Input
              id="delete-all-participants-confirm"
              value={deleteAllConfirmText}
              onChange={(e) => {
                setDeleteAllConfirmText(e.target.value);
                setDeleteAllError(null);
              }}
              placeholder="SUPPRIMER"
              autoComplete="off"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteAllOpen(false)}
              disabled={isDeletingAll}
            >
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDeleteAll}
              disabled={
                isDeletingAll ||
                deleteAllConfirmText.trim().toUpperCase() !== "SUPPRIMER"
              }
            >
              {isDeletingAll && <Loader2 className="size-4 animate-spin" />}
              Supprimer tout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
