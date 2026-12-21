"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { NATIVE_SELECT_CLASS } from "@/components/shared/form-styles";
import {
  BooleanSelect,
  GenderSelect,
  ResidenceSelect,
} from "@/features/participants/components/participant-form-controls";
import {
  formatSessionLabel,
  participantInputSchema,
  type Gender,
  type ParticipantDTO,
  type ParticipantInput,
  type ResidenceArea,
  type SessionSummaryDTO,
} from "@/features/participants/schemas";
import { readApiJson, toUserErrorMessage } from "@/lib/http";

interface ParticipantDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: ParticipantDTO | null;
  sessions?: SessionSummaryDTO[];
  onSaved: (message: string) => Promise<void> | void;
}

interface FormState {
  fullName: string;
  phone: string;
  gender: Gender | null;
  age: string;
  hasDisability: boolean | null;
  email: string;
  residenceArea: ResidenceArea | null;
  consentGiven: boolean | null;
  hasSigned: boolean;
  sessionId: string;
}

function toInitialFormState(participant: ParticipantDTO | null): FormState {
  if (!participant) {
    return {
      fullName: "",
      phone: "",
      gender: null,
      age: "",
      hasDisability: null,
      email: "",
      residenceArea: null,
      consentGiven: null,
      hasSigned: false,
      sessionId: "",
    };
  }
  return {
    fullName: participant.fullName,
    phone: participant.phone ?? "",
    gender: participant.gender,
    age: participant.age !== null ? String(participant.age) : "",
    hasDisability: participant.hasDisability,
    email: participant.email ?? "",
    residenceArea: participant.residenceArea,
    consentGiven: participant.consentGiven,
    hasSigned: participant.hasSigned,
    sessionId: participant.sessionId ?? "",
  };
}

interface ParticipantFormProps {
  participant: ParticipantDTO | null;
  sessions: SessionSummaryDTO[];
  onCancel: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

function ParticipantForm({
  participant,
  sessions,
  onCancel,
  onSaved,
}: ParticipantFormProps) {
  const isEditing = participant !== null;
  const [form, setForm] = React.useState<FormState>(() =>
    toInitialFormState(participant)
  );
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const payload: Record<string, unknown> = {
      fullName: form.fullName,
      phone: form.phone,
      gender: form.gender,
      age: form.age,
      hasDisability: form.hasDisability,
      email: form.email,
      residenceArea: form.residenceArea,
      consentGiven: form.consentGiven,
      hasSigned: form.hasSigned,
      sessionId: form.sessionId || null,
    };

    const parsed = participantInputSchema.safeParse(payload);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Veuillez vérifier les champs."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = isEditing
        ? `/api/participants/${participant.id}`
        : "/api/participants";
      const method = isEditing ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data satisfies ParticipantInput),
      });

      await readApiJson<{ error?: string }>(
        response,
        "Erreur lors de l'enregistrement."
      );

      onCancel();
      await onSaved(
        isEditing
          ? "Participant mis à jour avec succès."
          : "Participant ajouté avec succès."
      );
    } catch (err) {
      setError(
        toUserErrorMessage(err, "Impossible d'enregistrer le participant.")
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="p-fullname">Prénom / Nom *</Label>
          <Input
            id="p-fullname"
            value={form.fullName}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, fullName: e.target.value }))
            }
            placeholder="Ex. Mame Sofiétou Ngom"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-phone">N° téléphone</Label>
          <Input
            id="p-phone"
            value={form.phone}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                phone: e.target.value.replace(/[\s\-–—.]+/g, ""),
              }))
            }
            placeholder="Ex. 767906564"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-email">E-mail</Label>
          <Input
            id="p-email"
            type="email"
            value={form.email}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, email: e.target.value }))
            }
            placeholder="exemple@domaine.com"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-gender">Sexe (H/F)</Label>
          <GenderSelect
            id="p-gender"
            value={form.gender}
            onChange={(gender) => setForm((prev) => ({ ...prev, gender }))}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-age">Âge</Label>
          <Input
            id="p-age"
            type="number"
            min={1}
            max={120}
            value={form.age}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, age: e.target.value }))
            }
            placeholder="Ex. 21"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-residence">Milieu de résidence</Label>
          <ResidenceSelect
            id="p-residence"
            value={form.residenceArea}
            onChange={(residenceArea) =>
              setForm((prev) => ({ ...prev, residenceArea }))
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-disability">Situation de handicap</Label>
          <BooleanSelect
            id="p-disability"
            aria-label="Situation de handicap"
            value={form.hasDisability}
            onChange={(hasDisability) =>
              setForm((prev) => ({ ...prev, hasDisability }))
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-consent">Consentement</Label>
          <BooleanSelect
            id="p-consent"
            aria-label="Consentement"
            value={form.consentGiven}
            onChange={(consentGiven) =>
              setForm((prev) => ({ ...prev, consentGiven }))
            }
          />
        </div>

        <div className="flex items-center gap-2.5 pt-6">
          <Checkbox
            id="p-signed"
            checked={form.hasSigned}
            onCheckedChange={(checked) =>
              setForm((prev) => ({ ...prev, hasSigned: Boolean(checked) }))
            }
          />
          <Label htmlFor="p-signed" className="cursor-pointer">
            Émargement (signature apposée)
          </Label>
        </div>

        {sessions.length > 0 && (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="p-session">Session / Fiche</Label>
            <select
              id="p-session"
              value={form.sessionId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, sessionId: e.target.value }))
              }
              className={NATIVE_SELECT_CLASS}
            >
              <option value="">Aucune session</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatSessionLabel(s)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Annuler
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          {isEditing ? "Enregistrer" : "Ajouter"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ParticipantDialog({
  open,
  onOpenChange,
  participant,
  sessions = [],
  onSaved,
}: ParticipantDialogProps) {
  const isEditing = participant !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Modifier le participant" : "Ajouter un participant"}
          </DialogTitle>
          <DialogDescription>
            Renseignez ou corrigez les informations personnelles du participant.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <ParticipantForm
            key={participant?.id ?? "new"}
            participant={participant}
            sessions={sessions}
            onCancel={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
