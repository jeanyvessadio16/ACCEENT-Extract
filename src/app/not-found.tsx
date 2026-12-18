import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/20 px-4 py-12">
      <Card className="w-full max-w-md text-center shadow-sm">
        <CardHeader className="items-center space-y-3">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-foreground">
            <FileQuestion className="size-6" />
          </div>
          <div className="space-y-1">
            <p className="font-mono text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              Erreur 404
            </p>
            <CardTitle className="text-xl">Page introuvable</CardTitle>
            <CardDescription>
              La page que vous recherchez n&apos;existe pas ou a été déplacée.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent />

        <CardFooter className="flex flex-wrap justify-center gap-2 border-t pt-4">
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/" />}
          >
            <ArrowLeft className="size-4" />
            Retour à l&apos;accueil
          </Button>
          <Button
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard" />}
          >
            Mon espace
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
