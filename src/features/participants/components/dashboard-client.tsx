"use client";

import { useSearchParams } from "next/navigation";
import { ExtractionDashboard } from "@/features/participants/components/extraction-dashboard";
import type { Role } from "@/generated/prisma/client";

interface DashboardClientProps {
  userEmail: string;
  userFirstName: string | null;
  userLastName: string | null;
  userRole: Role;
  basePath?: "/admin" | "/author";
}

export function DashboardClient({
  userEmail,
  userFirstName,
  userLastName,
  userRole,
  basePath,
}: DashboardClientProps) {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab =
    tabParam === "list"
      ? "list"
      : tabParam === "trash"
        ? "trash"
        : tabParam === "assistant"
          ? "assistant"
          : "extract";

  return (
    <ExtractionDashboard
      key={tab}
      initialTab={tab}
      basePath={basePath}
      userEmail={userEmail}
      userFirstName={userFirstName}
      userLastName={userLastName}
      userRole={userRole}
    />
  );
}
