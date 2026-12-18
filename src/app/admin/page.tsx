import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { DashboardClient } from "@/components/dashboard-client";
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
        <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Chargement de l&apos;espace administrateur...
        </div>
      }
    >
      <ProtectedAdminPage />
    </Suspense>
  );
}
