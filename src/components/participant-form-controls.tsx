"use client";

import * as React from "react";
import { cn } from "cn";
import type { Gender, ResidenceArea } from "@/lib/schemas/participant";

export const NATIVE_SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

export function booleanToSelectValue(value: boolean | null): string {
  if (value === true) return "true";
  if (value === false) return "false";
  return "";
}

export function selectValueToBoolean(value: string): boolean | null {
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

interface GenderSelectProps {
  id?: string;
  value: Gender | null;
  onChange: (value: Gender | null) => void;
  className?: string;
  "aria-label"?: string;
}

export function GenderSelect({
  id,
  value,
  onChange,
  className,
  "aria-label": ariaLabel = "Sexe",
}: GenderSelectProps) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value ?? ""}
      onChange={(e) => {
        const next = e.target.value;
        onChange(next === "MALE" || next === "FEMALE" ? next : null);
      }}
      className={cn(NATIVE_SELECT_CLASS, className)}
    >
      <option value="">—</option>
      <option value="MALE">Homme (H/M)</option>
      <option value="FEMALE">Femme (F)</option>
    </select>
  );
}

interface ResidenceSelectProps {
  id?: string;
  value: ResidenceArea | null;
  onChange: (value: ResidenceArea | null) => void;
  className?: string;
  "aria-label"?: string;
}

export function ResidenceSelect({
  id,
  value,
  onChange,
  className,
  "aria-label": ariaLabel = "Milieu de résidence",
}: ResidenceSelectProps) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value ?? ""}
      onChange={(e) => {
        const next = e.target.value;
        onChange(next === "URBAN" || next === "RURAL" ? next : null);
      }}
      className={cn(NATIVE_SELECT_CLASS, className)}
    >
      <option value="">—</option>
      <option value="URBAN">Urbain</option>
      <option value="RURAL">Rural</option>
    </select>
  );
}

interface BooleanSelectProps {
  id?: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
  emptyLabel?: string;
  trueLabel?: string;
  falseLabel?: string;
  className?: string;
  "aria-label"?: string;
}

export function BooleanSelect({
  id,
  value,
  onChange,
  emptyLabel = "—",
  trueLabel = "Oui",
  falseLabel = "Non",
  className,
  "aria-label": ariaLabel,
}: BooleanSelectProps) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={booleanToSelectValue(value)}
      onChange={(e) => onChange(selectValueToBoolean(e.target.value))}
      className={cn(NATIVE_SELECT_CLASS, className)}
    >
      <option value="">{emptyLabel}</option>
      <option value="true">{trueLabel}</option>
      <option value="false">{falseLabel}</option>
    </select>
  );
}
