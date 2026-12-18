import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { AdminUsersTable } from "@/components/admin-users-table";
import { AppSidebarShell } from "@/components/app-sidebar-shell";
import { prisma } from "@/lib/prisma";
import { getAppUser } from "@/lib/supabase/auth";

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
    redirect("/author");
  }

  const [activeCount, trashCount] = await Promise.all([
    prisma.participant.count({ where: { deletedAt: null } }),
    prisma.participant.count({ where: { deletedAt: { not: null } } }),
  ]);

  return (
    <AppSidebarShell
      activeNav="admin-users"
      basePath="/admin"
      activeCount={activeCount}
      trashCount={trashCount}
      userEmail={user.email}
      userFirstName={user.firstName}
      userLastName={user.lastName}
      userRole={user.role}
      title="Gestion des utilisateurs"
      subtitle="Gérez les comptes et les rôles ADMIN / AUTHOR."
    >
      <AdminUsersTable currentUserId={user.id} />
    </AppSidebarShell>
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
