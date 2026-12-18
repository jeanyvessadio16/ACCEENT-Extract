"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  React.useEffect(() => {
    console.error("[App ErrorBoundary]", error);
  }, [error]);

  const digest =
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string"
      ? (error as { digest: string }).digest
      : null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/20 px-4 py-12">
      <Card className="w-full max-w-md text-center shadow-sm">
        <CardHeader className="items-center space-y-3">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangle className="size-6" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-xl">
              Une erreur inattendue est survenue
            </CardTitle>
            <CardDescription>
              Le chargement de cette page a échoué. Vous pouvez réessayer ou
              revenir à l&apos;accueil.
            </CardDescription>
          </div>
        </CardHeader>

        {digest && (
          <CardContent>
            <p className="rounded-lg border bg-muted/40 px-3 py-1.5 font-mono text-xs text-muted-foreground">
              Référence : {digest}
            </p>
          </CardContent>
        )}

        <CardFooter className="flex flex-wrap justify-center gap-2 border-t pt-4">
          <Button type="button" size="sm" onClick={() => retry()}>
            <RotateCcw className="size-4" />
            Réessayer
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/" />}
          >
            <Home className="size-4" />
            Retour à l&apos;accueil
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
