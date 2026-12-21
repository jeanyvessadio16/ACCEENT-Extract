"use client";

import * as React from "react";
import Image from "next/image";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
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
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  BooleanSelect,
  GenderSelect,
  ResidenceSelect,
} from "@/features/participants/components/participant-form-controls";
import {
  hasSessionData,
  isValidEmailOrEmpty,
  normalizePhone,
  participantInputSchema,
  type ExtractedParticipant,
  type ParticipantInput,
  type SessionInput,
} from "@/features/participants/schemas";
import { readApiJson, toUserErrorMessage } from "@/lib/http";

export interface ReviewRow extends ExtractedParticipant {
  localId: string;
}

interface ReviewTableProps {
  rows: ReviewRow[];
  session: SessionInput;
  onChangeSession: React.Dispatch<React.SetStateAction<SessionInput>>;
  previewUrl: string | null;
  isPdf: boolean;
  fileName: string | null;
  onChangeRows: React.Dispatch<React.SetStateAction<ReviewRow[]>>;
  onReset: () => void;
  onSaved: (count: number) => Promise<void> | void;
}

function createEmptyRow(): ReviewRow {
  return {
    localId: crypto.randomUUID(),
    fullName: "",
    phone: null,
    gender: null,
    age: null,
    hasDisability: null,
    email: null,
    residenceArea: null,
    consentGiven: null,
    hasSigned: false,
    warning: null,
  };
}

export function ReviewTable({
  rows,
  session,
  onChangeSession,
  previewUrl,
  isPdf,
  fileName,
  onChangeRows,
  onReset,
  onSaved,
}: ReviewTableProps) {
  const [showPreview, setShowPreview] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [existingDupes, setExistingDupes] = React.useState<{
    phones: string[];
    emails: string[];
  }>({ phones: [], emails: [] });
  const [deleteTarget, setDeleteTarget] = React.useState<{
    localId: string;
    index: number;
    fullName: string;
  } | null>(null);

  const phoneKey = rows
    .map((r) => normalizePhone(r.phone) ?? "")
    .filter(Boolean)
    .join("|");
  const emailKey = rows
    .map((r) => (r.email ?? "").trim().toLowerCase())
    .filter(Boolean)
    .join("|");

  React.useEffect(() => {
    const phones = phoneKey ? phoneKey.split("|") : [];
    const emails = emailKey ? emailKey.split("|") : [];

    let cancelled = false;
    const timer = setTimeout(() => {
      if (phones.length === 0 && emails.length === 0) {
        if (!cancelled) setExistingDupes({ phones: [], emails: [] });
        return;
      }

      void (async () => {
        try {
          const response = await fetch("/api/participants/duplicates", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phones, emails }),
          });
          const data = await readApiJson<{
            existingPhones?: string[];
            existingEmails?: string[];
            error?: string;
          }>(response, "Impossible de vérifier les doublons.");
          if (!cancelled) {
            setExistingDupes({
              phones: data.existingPhones ?? [],
              emails: data.existingEmails ?? [],
            });
          }
        } catch {
          // Non-blocking duplicate hint failure.
        }
      })();
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneKey, emailKey]);

  const batchDuplicates = React.useMemo(() => {
    const phoneCounts = new Map<string, number>();
    const emailCounts = new Map<string, number>();
    for (const r of rows) {
      const p = normalizePhone(r.phone);
      if (p) phoneCounts.set(p, (phoneCounts.get(p) ?? 0) + 1);
      const e = (r.email ?? "").trim().toLowerCase();
      if (e) emailCounts.set(e, (emailCounts.get(e) ?? 0) + 1);
    }
    return {
      phones: new Set(
        Array.from(phoneCounts.entries())
          .filter(([, count]) => count > 1)
          .map(([val]) => val)
      ),
      emails: new Set(
        Array.from(emailCounts.entries())
          .filter(([, count]) => count > 1)
          .map(([val]) => val)
      ),
    };
  }, [rows]);

  const dbDuplicatePhones = React.useMemo(
    () => new Set(existingDupes.phones),
    [existingDupes.phones]
  );
  const dbDuplicateEmails = React.useMemo(
    () => new Set(existingDupes.emails),
    [existingDupes.emails]
  );

  function getRowDuplicateNotes(row: ReviewRow): string[] {
    const notes: string[] = [];
    const p = normalizePhone(row.phone);
    const e = (row.email ?? "").trim().toLowerCase();
    if (p && dbDuplicatePhones.has(p)) notes.push("Téléphone déjà en base");
    if (p && batchDuplicates.phones.has(p))
      notes.push("Téléphone en double dans cette fiche");
    if (e && dbDuplicateEmails.has(e)) notes.push("E-mail déjà en base");
    if (e && batchDuplicates.emails.has(e))
      notes.push("E-mail en double dans cette fiche");
    return notes;
  }

  const duplicateRowCount = rows.filter(
    (r) => getRowDuplicateNotes(r).length > 0
  ).length;

  const issueCount = rows.filter(
    (r) =>
      r.fullName.trim().length === 0 ||
      !isValidEmailOrEmpty(r.email) ||
      Boolean(r.warning)
  ).length;

  function updateRow(localId: string, patch: Partial<ReviewRow>) {
    onChangeRows((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row))
    );
    setSaveError(null);
  }

  function removeRow(localId: string) {
    onChangeRows((prev) => prev.filter((row) => row.localId !== localId));
    setSaveError(null);
  }

  async function handleSaveAll() {
    setSaveError(null);
    if (rows.length === 0) {
      setSaveError("Ajoutez au moins un participant avant d'enregistrer.");
      return;
    }

    const validated: ParticipantInput[] = [];
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const parsed = participantInputSchema.safeParse({
        fullName: row.fullName,
        phone: row.phone,
        gender: row.gender,
        age: row.age,
        hasDisability: row.hasDisability,
        email: row.email,
        residenceArea: row.residenceArea,
        consentGiven: row.consentGiven,
        hasSigned: row.hasSigned,
      });

      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? "Champ invalide";
        setSaveError(`Ligne ${index + 1} : ${msg}`);
        return;
      }
      validated.push(parsed.data);
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/participants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participants: validated,
          session: hasSessionData(session) ? session : null,
        }),
      });

      const data = await readApiJson<{
        count?: number;
        error?: string;
      }>(response, "Échec de l'enregistrement.");

      await onSaved(data.count ?? validated.length);
    } catch (err) {
      setSaveError(
        toUserErrorMessage(err, "Impossible d'enregistrer les participants.")
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
    <Card>
      <CardHeader className="border-b">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Vérification des données extraites</CardTitle>
            <Badge variant="secondary">{rows.length} ligne(s)</Badge>
            {issueCount > 0 && (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                <AlertTriangle className="size-3" />
                {issueCount} à vérifier
              </Badge>
            )}
            {duplicateRowCount > 0 && (
              <Badge
                variant="outline"
                className="border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300"
              >
                <AlertTriangle className="size-3" />
                {duplicateRowCount} doublon(s)
              </Badge>
            )}
          </div>
          <CardDescription>
            Contrôlez et corrigez si besoin chaque champ avant d&apos;enregistrer
            dans la base PostgreSQL.
          </CardDescription>
        </div>

        <CardAction className="flex flex-wrap items-center gap-2">
          {previewUrl && !isPdf && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPreview((prev) => !prev)}
            >
              {showPreview ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
              {showPreview ? "Masquer la fiche" : "Afficher la fiche"}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChangeRows((prev) => [...prev, createEmptyRow()])}
          >
            <Plus className="size-4" />
            Ajouter une ligne
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            disabled={isSaving}
          >
            <RotateCcw className="size-4" />
            Réinitialiser
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        {saveError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {saveError}
          </div>
        )}

        {duplicateRowCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-800 dark:text-orange-300">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              {duplicateRowCount} ligne(s) présente(nt) un numéro de téléphone
              ou une adresse e-mail en double (dans la base ou dans cette
              fiche). Vérifiez avant d&apos;enregistrer.
            </span>
          </div>
        )}

        {/* Session / Sheet header metadata */}
        <div className="rounded-xl border bg-muted/20 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Informations de la fiche (session)
            </p>
            <span className="text-[11px] text-muted-foreground">
              Optionnel — regroupe les participants
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <Label htmlFor="s-program" className="text-xs">
                Programme
              </Label>
              <Input
                id="s-program"
                value={session.programName ?? ""}
                onChange={(e) =>
                  onChangeSession((prev) => ({
                    ...prev,
                    programName: e.target.value || null,
                  }))
                }
                placeholder="Ex. YEAH"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-org" className="text-xs">
                Organisation
              </Label>
              <Input
                id="s-org"
                value={session.partnerOrg ?? ""}
                onChange={(e) =>
                  onChangeSession((prev) => ({
                    ...prev,
                    partnerOrg: e.target.value || null,
                  }))
                }
                placeholder="Ex. ACCEENT"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-activity" className="text-xs">
                Activité
              </Label>
              <Input
                id="s-activity"
                value={session.activity ?? ""}
                onChange={(e) =>
                  onChangeSession((prev) => ({
                    ...prev,
                    activity: e.target.value || null,
                  }))
                }
                placeholder="Ex. Leadership"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-date" className="text-xs">
                Date
              </Label>
              <Input
                id="s-date"
                value={session.sessionDate ?? ""}
                onChange={(e) =>
                  onChangeSession((prev) => ({
                    ...prev,
                    sessionDate: e.target.value || null,
                  }))
                }
                placeholder="Ex. 01 Décembre 2026"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="s-location" className="text-xs">
                Lieu
              </Label>
              <Input
                id="s-location"
                value={session.location ?? ""}
                onChange={(e) =>
                  onChangeSession((prev) => ({
                    ...prev,
                    location: e.target.value || null,
                  }))
                }
                placeholder="Ex. Dakar"
              />
            </div>
          </div>
        </div>

        {previewUrl && !isPdf && showPreview && (
          <div className="overflow-hidden rounded-lg border bg-muted/30 p-2">
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">
              Document source : {fileName}
            </p>
            <div className="max-h-72 overflow-auto rounded-md border bg-background">
              <Image
                src={previewUrl}
                alt="Aperçu de la fiche numérisée"
                width={1200}
                height={850}
                unoptimized
                className="h-auto w-full object-contain"
              />
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="w-10 text-center">N°</TableHead>
                <TableHead className="min-w-48">Prénom / Nom *</TableHead>
                <TableHead className="min-w-36">N° téléphone</TableHead>
                <TableHead className="min-w-32">Sexe</TableHead>
                <TableHead className="w-20">Âge</TableHead>
                <TableHead className="min-w-24">Handicap</TableHead>
                <TableHead className="min-w-52">E-mail</TableHead>
                <TableHead className="min-w-28">Milieu</TableHead>
                <TableHead className="min-w-24">Consent.</TableHead>
                <TableHead className="w-20 text-center">Signé</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => {
                const emailInvalid = !isValidEmailOrEmpty(row.email);
                const nameInvalid = row.fullName.trim().length === 0;
                const duplicateNotes = getRowDuplicateNotes(row);
                const hasDuplicate = duplicateNotes.length > 0;
                const hasAlert =
                  emailInvalid || nameInvalid || Boolean(row.warning) || hasDuplicate;

                return (
                  <React.Fragment key={row.localId}>
                    <TableRow
                      className={
                        hasAlert
                          ? "bg-amber-50/60 dark:bg-amber-950/20"
                          : undefined
                      }
                    >
                      <TableCell className="text-center text-xs font-medium text-muted-foreground">
                        {index + 1}
                      </TableCell>
                      <TableCell>
                        <Input
                          aria-label={`Prénom et nom ligne ${index + 1}`}
                          value={row.fullName}
                          onChange={(e) =>
                            updateRow(row.localId, { fullName: e.target.value })
                          }
                          aria-invalid={nameInvalid}
                          placeholder="Prénom Nom"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          aria-label={`Téléphone ligne ${index + 1}`}
                          value={row.phone ?? ""}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              phone: normalizePhone(e.target.value),
                            })
                          }
                          placeholder="770000000"
                        />
                      </TableCell>
                      <TableCell>
                        <GenderSelect
                          aria-label={`Sexe ligne ${index + 1}`}
                          value={row.gender}
                          onChange={(gender) => updateRow(row.localId, { gender })}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          aria-label={`Âge ligne ${index + 1}`}
                          type="number"
                          min={1}
                          max={120}
                          value={row.age ?? ""}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            const num = val ? Number.parseInt(val, 10) : null;
                            updateRow(row.localId, {
                              age:
                                num !== null && Number.isFinite(num)
                                  ? num
                                  : null,
                            });
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <BooleanSelect
                          aria-label={`Handicap ligne ${index + 1}`}
                          value={row.hasDisability}
                          onChange={(hasDisability) =>
                            updateRow(row.localId, { hasDisability })
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          aria-label={`E-mail ligne ${index + 1}`}
                          value={row.email ?? ""}
                          onChange={(e) =>
                            updateRow(row.localId, {
                              email: e.target.value || null,
                            })
                          }
                          aria-invalid={emailInvalid}
                          placeholder="email@exemple.com"
                        />
                      </TableCell>
                      <TableCell>
                        <ResidenceSelect
                          aria-label={`Milieu ligne ${index + 1}`}
                          value={row.residenceArea}
                          onChange={(residenceArea) =>
                            updateRow(row.localId, { residenceArea })
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <BooleanSelect
                          aria-label={`Consentement ligne ${index + 1}`}
                          value={row.consentGiven}
                          onChange={(consentGiven) =>
                            updateRow(row.localId, { consentGiven })
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          <Checkbox
                            aria-label={`Émargement ligne ${index + 1}`}
                            checked={row.hasSigned}
                            onCheckedChange={(checked) =>
                              updateRow(row.localId, {
                                hasSigned: Boolean(checked),
                              })
                            }
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() =>
                            setDeleteTarget({
                              localId: row.localId,
                              index: index + 1,
                              fullName: row.fullName.trim(),
                            })
                          }
                          aria-label={`Supprimer la ligne ${index + 1}`}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                    {(row.warning || emailInvalid || hasDuplicate) && (
                      <TableRow className="bg-amber-50/40 hover:bg-amber-50/40 dark:bg-amber-950/10">
                        <TableCell />
                        <TableCell colSpan={10} className="py-1.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="size-3.5 shrink-0" />
                            {hasDuplicate && (
                              <Badge
                                variant="outline"
                                className="border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300"
                              >
                                Doublon : {duplicateNotes.join(" · ")}
                              </Badge>
                            )}
                            {row.warning && <span>{row.warning}</span>}
                            {emailInvalid && (
                              <span className="font-medium">
                                E-mail incomplet ou invalide (à corriger ou
                                vider avant enregistrement).
                              </span>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-muted-foreground">
            Les champs laissés vides seront enregistrés comme non renseignés.
          </p>
          <Button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving || rows.length === 0}
          >
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Enregistrer {rows.length} participant(s)
          </Button>
        </div>
      </CardContent>
    </Card>

    <Dialog
      open={deleteTarget !== null}
      onOpenChange={(open) => {
        if (!open) setDeleteTarget(null);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Confirmer la suppression</DialogTitle>
          <DialogDescription>
            Voulez-vous vraiment retirer{" "}
            <span className="font-medium text-foreground">
              {deleteTarget?.fullName || `la ligne ${deleteTarget?.index}`}
            </span>{" "}
            de la liste extraite ?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setDeleteTarget(null)}
          >
            Annuler
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              if (deleteTarget) {
                removeRow(deleteTarget.localId);
                setDeleteTarget(null);
              }
            }}
          >
            Supprimer la ligne
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
  );
}
