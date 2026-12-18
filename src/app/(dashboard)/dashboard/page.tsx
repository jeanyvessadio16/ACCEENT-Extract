import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/page-loading";
import { getAppUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Redirection — ACCEENT Extraction",
  description: "Redirection vers votre espace ACCEENT.",
};

async function DashboardRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getAppUser();
  const resolved = await searchParams;
  const tab =
    resolved.tab === "list" ||
    resolved.tab === "trash" ||
    resolved.tab === "assistant"
      ? resolved.tab
      : null;
  const suffix = tab ? `?tab=${tab}` : "";

  if (!user) {
    return redirect(`/login?next=${encodeURIComponent(`/dashboard${suffix}`)}`);
  }

  return redirect(`${user.role === "ADMIN" ? "/admin" : "/author"}${suffix}`);
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense
      fallback={<PageLoading message="Redirection vers votre espace..." />}
    >
      <DashboardRedirect searchParams={searchParams} />
    </Suspense>
  );
}
