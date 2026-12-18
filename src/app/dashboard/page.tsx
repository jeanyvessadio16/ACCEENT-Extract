import type { Metadata } from "next";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { DashboardClient } from "@/app/dashboard/dashboard-client";

export const metadata: Metadata = {
  title: "Tableau de bord — ACCEENT Extraction",
  description:
    "Importez vos fiches de présence, vérifiez les participants extraits et exportez en Excel.",
};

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
      <DashboardClient />
    </Suspense>
  );
}
