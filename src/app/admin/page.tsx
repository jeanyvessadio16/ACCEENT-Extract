import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/page-loading";
import { DashboardClient } from "@/features/participants/components/dashboard-client";
import { getAppUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Espace Admin — ACCEENT Extraction",
  description:
    "Supervisez tous les participants, gérez les utilisateurs et exportez en Excel.",
};

async function ProtectedAdminPage() {
  const user = await getAppUser();
  if (!user) {
    redirect("/login?next=/admin");
  }
  if (user.role !== "ADMIN") {
    redirect("/author");
  }

  return (
    <DashboardClient
      basePath="/admin"
      userEmail={user.email}
      userFirstName={user.firstName}
      userLastName={user.lastName}
      userRole={user.role}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <PageLoading message="Chargement de l'espace administrateur..." />
      }
    >
      <ProtectedAdminPage />
    </Suspense>
  );
}
