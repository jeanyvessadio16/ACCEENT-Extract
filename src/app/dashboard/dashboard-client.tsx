"use client";

import { useSearchParams } from "next/navigation";
import { ExtractionDashboard } from "@/components/extraction-dashboard";

interface DashboardClientProps {
  userEmail: string | null;
}

export function DashboardClient({ userEmail }: DashboardClientProps) {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "list" ? "list" : "extract";

  return <ExtractionDashboard key={tab} initialTab={tab} userEmail={userEmail} />;
}
