"use client";

import { useSearchParams } from "next/navigation";
import { AuthForm } from "@/features/auth/components/auth-form";

export function LoginClient() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const errorParam = searchParams.get("error");
  const initialError =
    errorParam === "confirmation"
      ? "Le lien de confirmation est invalide ou a expiré. Veuillez réessayer."
      : null;

  return (
    <AuthForm
      mode="login"
      nextPath={nextPath}
      initialError={initialError}
    />
  );
}
