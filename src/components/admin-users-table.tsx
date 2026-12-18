"use client";

import * as React from "react";
import { CheckCircle2, Loader2, Shield, Users, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NATIVE_SELECT_CLASS } from "@/components/participant-form-controls";
import type { Role } from "@/generated/prisma/client";

interface AdminUserDTO {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: Role;
  createdAt: string;
}

interface AdminUsersTableProps {
  currentUserId: string;
}

export function AdminUsersTable({ currentUserId }: AdminUsersTableProps) {
  const [users, setUsers] = React.useState<AdminUserDTO[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    async function fetchUsers() {
      try {
        const response = await fetch("/api/admin/users", { cache: "no-store" });
        const data = (await response.json()) as {
          users?: AdminUserDTO[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "Impossible de charger les comptes.");
        }
        if (!cancelled) {
          setUsers(data.users ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: "error",
            text:
              err instanceof Error
                ? err.message
                : "Impossible de charger les utilisateurs.",
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRoleChange(userId: string, nextRole: Role) {
    setUpdatingId(userId);
    setBanner(null);
    try {
      const response = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });

      const data = (await response.json()) as {
        user?: AdminUserDTO;
        error?: string;
      };

      if (!response.ok || !data.user) {
        throw new Error(data.error ?? "Impossible de modifier le rôle.");
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? data.user! : u))
      );
      setBanner({
        type: "success",
        text: `Rôle de ${data.user.email} mis à jour (${nextRole}).`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erreur lors de la mise à jour du rôle.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {banner && (
        <div
          role="status"
          className={
            banner.type === "success"
              ? "flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200"
              : "flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          }
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" && (
              <CheckCircle2 className="size-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setBanner(null)}
            aria-label="Fermer"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      <Card>
        <CardHeader className="border-b">
          <div className="flex items-center gap-2">
            <Shield className="size-5 text-primary" />
            <CardTitle>Gestion des utilisateurs et des rôles</CardTitle>
            <Badge variant="secondary">{users.length}</Badge>
          </div>
          <CardDescription>
            Les comptes <strong>ADMIN</strong> voient et gèrent tous les
            participants ainsi que les rôles. Les comptes <strong>AUTHOR</strong>{" "}
            disposent d&apos;un espace indépendant pour extraire, modifier,
            supprimer et exporter leurs propres participants.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-4">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Chargement des utilisateurs...
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-12 text-center">
              <Users className="size-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">Aucun utilisateur enregistré.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Prénom</TableHead>
                    <TableHead>Nom</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead className="w-44">Rôle</TableHead>
                    <TableHead className="w-36">Inscrit le</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => {
                    const isSelf = u.id === currentUserId;
                    const isUpdating = updatingId === u.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <span>{u.firstName ?? "—"}</span>
                            {isSelf && <Badge variant="outline">Vous</Badge>}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">
                          {u.lastName ?? "—"}
                        </TableCell>
                        <TableCell className="text-sm">{u.email}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Rôle de ${u.email}`}
                              value={u.role}
                              disabled={isSelf || isUpdating}
                              onChange={(e) => {
                                const next = e.target.value;
                                if (next === "ADMIN" || next === "AUTHOR") {
                                  void handleRoleChange(u.id, next);
                                }
                              }}
                              className={NATIVE_SELECT_CLASS}
                            >
                              <option value="ADMIN">ADMIN</option>
                              <option value="AUTHOR">AUTHOR</option>
                            </select>
                            {isUpdating && (
                              <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(u.createdAt).toLocaleDateString("fr-FR")}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
