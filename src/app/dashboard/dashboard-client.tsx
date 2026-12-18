"use client";

import { useSearchParams } from "next/navigation";
import { ExtractionDashboard } from "@/components/extraction-dashboard";
import type { Role } from "@/generated/prisma/client";

interface DashboardClientProps {
  userEmail: string;
  userFirstName: string | null;
  userLastName: string | null;
  userRole: Role;
}

export function DashboardClient({
  userEmail,
  userFirstName,
  userLastName,
  userRole,
}: DashboardClientProps) {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab =
    tabParam === "list"
      ? "list"
      : tabParam === "trash"
        ? "trash"
        : "extract";

  return (
    <ExtractionDashboard
      key={tab}
      initialTab={tab}
      userEmail={userEmail}
      userFirstName={userFirstName}
      userLastName={userLastName}
      userRole={userRole}
    />
  );
}
