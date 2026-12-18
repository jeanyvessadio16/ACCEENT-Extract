import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Loader2, ScanText } from "lucide-react";
import { AdminUsersTable } from "@/components/admin-users-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAppUser } from "@/lib/supabase/auth";
import { formatUserDisplayName } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Utilisateurs — Administration ACCEENT",
  description: "Gestion des rôles ADMIN et AUTHOR.",
};

async function ProtectedAdminUsers() {
  const user = await getAppUser();
  if (!user) {
    redirect("/login?next=/admin/users");
  }
  if (user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-muted/20">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-opacity hover:opacity-85"
            >
              <ScanText className="size-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight">
                  Administration
                </h1>
                <Badge>Admin</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {formatUserDisplayName(user)}
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard" />}
          >
            <ArrowLeft className="size-4" />
            Retour au tableau de bord
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <AdminUsersTable currentUserId={user.id} />
      </main>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Chargement de l&apos;administration...
        </div>
      }
    >
      <ProtectedAdminUsers />
    </Suspense>
  );
}
