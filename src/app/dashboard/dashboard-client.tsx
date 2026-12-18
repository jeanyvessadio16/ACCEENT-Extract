"use client";

import { useSearchParams } from "next/navigation";
import { ExtractionDashboard } from "@/components/extraction-dashboard";

export function DashboardClient() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "list" ? "list" : "extract";

  return <ExtractionDashboard key={tab} initialTab={tab} />;
}
