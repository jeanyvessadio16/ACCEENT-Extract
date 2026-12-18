"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import {
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  ScanText,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Role } from "@/generated/prisma/client";
import { formatUserDisplayName } from "@/lib/supabase/config";

export type SidebarNavKey =
  | "extract"
  | "list"
  | "trash"
  | "assistant"
  | "admin-users";

interface AppSidebarShellProps {
  activeNav: SidebarNavKey;
  basePath?: "/admin" | "/author";
  onSelectDashboardTab?: (
    tab: "extract" | "list" | "trash" | "assistant"
  ) => void;
  activeCount?: number;
  trashCount?: number;
  userEmail?: string | null;
  userFirstName?: string | null;
  userLastName?: string | null;
  userRole: Role;
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  fullHeight?: boolean;
  children: React.ReactNode;
}

function getUserInitials(
  firstName?: string | null,
  lastName?: string | null,
  email?: string | null
): string {
  const f = firstName?.trim()[0] ?? "";
  const l = lastName?.trim()[0] ?? "";
  const combined = `${f}${l}`.toUpperCase();
  if (combined) return combined;
  const fromEmail = email?.trim()[0]?.toUpperCase();
  return fromEmail || "U";
}

export function AppSidebarShell({
  activeNav,
  basePath,
  onSelectDashboardTab,
  activeCount,
  trashCount,
  userEmail,
  userFirstName,
  userLastName,
  userRole,
  title,
  subtitle,
  headerActions,
  fullHeight = false,
  children,
}: AppSidebarShellProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isSigningOut, setIsSigningOut] = React.useState(false);

  const isAdmin = userRole === "ADMIN";
  const resolvedBasePath = basePath ?? (isAdmin ? "/admin" : "/author");
  const displayName = formatUserDisplayName({
    firstName: userFirstName,
    lastName: userLastName,
    email: userEmail,
  });
  const initials = getUserInitials(userFirstName, userLastName, userEmail);

  const navItems: Array<{
    key: "extract" | "list" | "trash" | "assistant";
    label: string;
    icon: typeof Sparkles;
    badge?: number;
  }> = [
    { key: "extract", label: "Extraire une fiche", icon: Sparkles },
    {
      key: "list",
      label: "Participants",
      icon: Users,
      badge: activeCount,
    },
    {
      key: "trash",
      label: "Corbeille",
      icon: Trash2,
      badge: trashCount,
    },
    {
      key: "assistant",
      label: "Assistant IA",
      icon: MessageSquareText,
    },
  ];

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await fetch("/auth/signout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  function renderSidebarContent(isMobile: boolean) {
    return (
      <div className="flex h-full flex-col">
        {/* Brand */}
        <div className="flex items-center justify-between gap-2 border-b border-sidebar-border px-4 py-4">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 transition-opacity hover:opacity-85"
          >
            <div className="flex size-9 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
              <ScanText className="size-4.5" />
            </div>
            <div className="min-w-0">
              <p className="font-heading text-sm font-semibold tracking-tight">
                ACCEENT
              </p>
              <p className="text-[11px] text-sidebar-foreground/65">
                {isAdmin ? "Espace Admin" : "Espace Auteur"}
              </p>
            </div>
          </Link>

          {isMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setMobileOpen(false)}
              aria-label="Fermer le menu"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>

        {/* Navigation */}
        <nav
          aria-label="Navigation principale"
          className="flex-1 space-y-6 overflow-y-auto px-3 py-4"
        >
          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-sidebar-foreground/55 uppercase">
              Espace de travail
            </p>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.key;
              const itemClasses = cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                isActive
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
              );

              const inner = (
                <>
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === "number" && (
                    <Badge
                      variant={isActive ? "secondary" : "outline"}
                      className="ml-auto shrink-0"
                    >
                      {item.badge}
                    </Badge>
                  )}
                </>
              );

              if (onSelectDashboardTab) {
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelectDashboardTab(item.key);
                      setMobileOpen(false);
                    }}
                    className={itemClasses}
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <Link
                  key={item.key}
                  href={`${resolvedBasePath}?tab=${item.key}`}
                  onClick={() => setMobileOpen(false)}
                  className={itemClasses}
                >
                  {inner}
                </Link>
              );
            })}
          </div>

          {isAdmin && (
            <div className="space-y-1">
              <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-sidebar-foreground/55 uppercase">
                Administration
              </p>
              <Link
                href="/admin/users"
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                  activeNav === "admin-users"
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                )}
              >
                <Shield className="size-4 shrink-0" />
                <span>Utilisateurs</span>
              </Link>
            </div>
          )}
        </nav>

        {/* User profile + signout footer */}
        <div className="mt-auto space-y-3 border-t border-sidebar-border p-3">
          <div className="flex items-center gap-2.5 px-1">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary/15 text-xs font-semibold text-sidebar-primary">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">
                {displayName ?? "Utilisateur"}
              </p>
              {userEmail && displayName !== userEmail && (
                <p className="truncate text-[11px] text-sidebar-foreground/60">
                  {userEmail}
                </p>
              )}
            </div>
            <Badge
              variant={isAdmin ? "default" : "secondary"}
              className="shrink-0"
            >
              {isAdmin ? "Admin" : "Auteur"}
            </Badge>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start"
            disabled={isSigningOut}
            onClick={() => void handleSignOut()}
          >
            {isSigningOut ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <LogOut className="size-4" />
            )}
            Déconnexion
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex bg-muted/20",
        fullHeight ? "h-dvh overflow-hidden" : "min-h-screen"
      )}
    >
      {/* Desktop fixed left sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-sidebar-border lg:bg-sidebar lg:text-sidebar-foreground">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          fullHeight && "min-h-0 overflow-hidden"
        )}
      >
        <header className="sticky top-0 z-20 shrink-0 border-b bg-background/95 backdrop-blur">
          <div
            className={cn(
              "mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8",
              fullHeight ? "py-2.5" : "py-3.5"
            )}
          >
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Ouvrir le menu"
              >
                <Menu className="size-4" />
              </Button>
              <div>
                <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
                {subtitle && (
                  <p className="text-xs text-muted-foreground">{subtitle}</p>
                )}
              </div>
            </div>

            {headerActions && (
              <div className="flex flex-wrap items-center gap-2">
                {headerActions}
              </div>
            )}
          </div>
        </header>

        <main
          className={cn(
            "mx-auto w-full max-w-7xl flex-1",
            fullHeight
              ? "flex min-h-0 flex-col gap-3 overflow-hidden px-3 py-3 sm:px-6 sm:py-4 lg:px-8"
              : "space-y-6 px-4 py-6 sm:px-6 lg:px-8"
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
