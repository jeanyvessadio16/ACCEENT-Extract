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
  const tab = searchParams.get("tab") === "list" ? "list" : "extract";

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
