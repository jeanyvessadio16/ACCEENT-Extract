import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/page-loading";
import { DashboardClient } from "@/features/participants/components/dashboard-client";
import { getAppUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Espace Auteur — ACCEENT Extraction",
  description:
    "Importez vos fiches de présence, vérifiez vos participants et exportez en Excel.",
};

async function ProtectedAuthorPage() {
  const user = await getAppUser();
  if (!user) {
    redirect("/login?next=/author");
  }
  if (user.role === "ADMIN") {
    redirect("/admin");
  }

  return (
    <DashboardClient
      basePath="/author"
      userEmail={user.email}
      userFirstName={user.firstName}
      userLastName={user.lastName}
      userRole={user.role}
    />
  );
}

export default function AuthorPage() {
  return (
    <Suspense
      fallback={<PageLoading message="Chargement de l'espace auteur..." />}
    >
      <ProtectedAuthorPage />
    </Suspense>
  );
}
