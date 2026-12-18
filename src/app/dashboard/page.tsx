import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { DashboardClient } from "@/app/dashboard/dashboard-client";
import { getAppUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Tableau de bord — ACCEENT Extraction",
  description:
    "Importez vos fiches de présence, vérifiez les participants extraits et exportez en Excel.",
};

async function ProtectedDashboard() {
  const user = await getAppUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <DashboardClient
      userEmail={user.email}
      userFirstName={user.firstName}
      userLastName={user.lastName}
      userRole={user.role}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Chargement du tableau de bord...
        </div>
      }
    >
      <ProtectedDashboard />
    </Suspense>
  );
}
