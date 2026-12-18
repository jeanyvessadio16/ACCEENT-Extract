import type { Metadata } from "next";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { LoginClient } from "@/app/login/login-client";

export const metadata: Metadata = {
  title: "Connexion — ACCEENT Extraction",
  description:
    "Connectez-vous à votre compte pour accéder à l'extraction des fiches ACCEENT.",
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Chargement...
        </div>
      }
    >
      <LoginClient />
    </Suspense>
  );
}
