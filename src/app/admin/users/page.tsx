import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppSidebarShell } from "@/components/layout/app-sidebar-shell";
import { PageLoading } from "@/components/shared/page-loading";
import { AdminUsersTable } from "@/features/admin/components/admin-users-table";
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
      fallback={<PageLoading message="Chargement de l'administration..." />}
    >
      <ProtectedAdminUsers />
    </Suspense>
  );
}
