"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  ScanText,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/supabase/config";

interface AuthFormProps {
  mode: "login" | "signup";
  nextPath?: string | null;
  initialError?: string | null;
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Adresse e-mail ou mot de passe incorrect.";
  }
  if (lower.includes("email not confirmed")) {
    return "Votre adresse e-mail n'est pas encore confirmée. Vérifiez votre boîte de réception.";
  }
  if (lower.includes("user already registered")) {
    return "Un compte existe déjà avec cette adresse e-mail.";
  }
  if (lower.includes("password should be at least")) {
    return "Le mot de passe doit contenir au moins 8 caractères.";
  }
  if (lower.includes("rate limit")) {
    return "Trop de tentatives. Veuillez réessayer dans quelques instants.";
  }
  return message;
}

export function AuthForm({ mode, nextPath, initialError }: AuthFormProps) {
  const router = useRouter();
  const isSignup = mode === "signup";
  const safeNext = sanitizeNextPath(nextPath, "/dashboard");

  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(initialError ?? null);
  const [confirmationSent, setConfirmationSent] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Veuillez saisir votre adresse e-mail.");
      return;
    }

    if (isSignup && password.length < 8) {
      setError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }

    if (isSignup && password !== confirmPassword) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();

      if (isSignup) {
        const trimmedFirst = firstName.trim();
        const trimmedLast = lastName.trim();
        const metadata = {
          ...(trimmedFirst ? { first_name: trimmedFirst } : {}),
          ...(trimmedLast ? { last_name: trimmedLast } : {}),
        };
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/confirm`,
            ...(Object.keys(metadata).length > 0 ? { data: metadata } : {}),
          },
        });

        if (signUpError) {
          throw new Error(translateAuthError(signUpError.message));
        }

        if (data.session) {
          router.push(safeNext);
          router.refresh();
          return;
        }

        setConfirmationSent(true);
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (signInError) {
          throw new Error(translateAuthError(signInError.message));
        }

        router.push(safeNext);
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de finaliser l'authentification."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 px-4 py-12">
      <Link
        href="/"
        className="mb-8 flex items-center gap-2.5 transition-opacity hover:opacity-85"
      >
        <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <ScanText className="size-5" />
        </div>
        <div>
          <span className="text-lg font-semibold tracking-tight">ACCEENT</span>
          <p className="text-xs text-muted-foreground">
            Extraction des fiches de présence
          </p>
        </div>
      </Link>

      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="space-y-1">
          <CardTitle className="text-xl">
            {isSignup ? "Créer un compte" : "Connexion"}
          </CardTitle>
          <CardDescription>
            {isSignup
              ? "Inscrivez-vous pour accéder à l'extraction et à l'export des participants."
              : "Connectez-vous pour accéder au tableau de bord protégé."}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {confirmationSent ? (
            <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                Vérifiez votre boîte e-mail
              </div>
              <p className="text-xs leading-relaxed opacity-90">
                Un lien de confirmation a été envoyé à{" "}
                <span className="font-medium">{email.trim()}</span>. Cliquez
                sur ce lien pour activer votre compte et accéder au tableau de
                bord.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/login" />}
              >
                Aller à la connexion
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </div>
              )}

              {isSignup && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-firstname">Prénom (optionnel)</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="auth-firstname"
                        type="text"
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Ex. Awa"
                        className="pl-8"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-lastname">Nom (optionnel)</Label>
                    <Input
                      id="auth-lastname"
                      type="text"
                      autoComplete="family-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Ex. Diop"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="auth-email">Adresse e-mail</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@exemple.com"
                    className="pl-8"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-password">Mot de passe</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="auth-password"
                    type="password"
                    autoComplete={
                      isSignup ? "new-password" : "current-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      isSignup ? "Minimum 8 caractères" : "Votre mot de passe"
                    }
                    className="pl-8"
                    required
                  />
                </div>
              </div>

              {isSignup && (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-password-confirm">
                    Confirmer le mot de passe
                  </Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="auth-password-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Répétez le mot de passe"
                      className="pl-8"
                      required
                    />
                  </div>
                </div>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowRight className="size-4" />
                )}
                {isSubmitting
                  ? "Traitement en cours..."
                  : isSignup
                    ? "Créer mon compte"
                    : "Se connecter"}
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="justify-center border-t text-xs text-muted-foreground">
          {isSignup ? (
            <p>
              Déjà un compte ?{" "}
              <Link
                href="/login"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Se connecter
              </Link>
            </p>
          ) : (
            <p>
              Pas encore de compte ?{" "}
              <Link
                href="/signup"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Créer un compte
              </Link>
            </p>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
