import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { DashboardClient } from "@/components/dashboard-client";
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
      fallback={
        <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Chargement de l&apos;espace auteur...
        </div>
      }
    >
      <ProtectedAuthorPage />
    </Suspense>
  );
}
