import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/page-loading";
import { LoginClient } from "@/features/auth/components/login-client";

export const metadata: Metadata = {
  title: "Connexion — ACCEENT Extraction",
  description:
    "Connectez-vous à votre compte pour accéder à l'extraction des fiches ACCEENT.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <LoginClient />
    </Suspense>
  );
}
