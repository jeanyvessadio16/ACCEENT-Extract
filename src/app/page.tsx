import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FileUp,
  ScanText,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const STEPS = [
  {
    number: "01",
    title: "Importer",
    description:
      "Déposez simplement une photo prise au téléphone ou un scan PDF de votre fiche de présence.",
    icon: FileUp,
  },
  {
    number: "02",
    title: "Vérifier",
    description:
      "L'IA extrait chaque ligne manuscrite et signale les champs douteux pour une validation rapide.",
    icon: ScanText,
  },
  {
    number: "03",
    title: "Exporter",
    description:
      "Enregistrez dans la base sécurisée et téléchargez un fichier Excel (.xlsx) propre en un clic.",
    icon: FileSpreadsheet,
  },
] as const;

const FEATURES = [
  {
    title: "Lecture manuscrite intelligente",
    description:
      "Reconnaît les noms, téléphones sans tirets, âges, sexes (H/F), milieux et signatures d'émargement.",
    icon: Sparkles,
  },
  {
    title: "Détection des champs incomplets",
    description:
      "Les adresses e-mail tronquées ou chiffres incertains sont surlignés sans jamais inventer de données.",
    icon: AlertTriangle,
  },
  {
    title: "Base de données sécurisée",
    description:
      "Stockage PostgreSQL sur Supabase avec recherche instantanée, filtres et édition en ligne.",
    icon: Database,
  },
  {
    title: "Export Excel prêt à partager",
    description:
      "Générez des tableaux structurés avec vos filtres actifs, prêts pour vos rapports ACCEENT.",
    icon: ShieldCheck,
  },
] as const;

const SAMPLE_PREVIEW_ROWS = [
  {
    name: "Awa Diop",
    phone: "771234567",
    gender: "Femme",
    area: "Urbain",
    signed: true,
    warning: false,
  },
  {
    name: "Moussa Ndiaye",
    phone: "769876543",
    gender: "Homme",
    area: "Rural",
    signed: true,
    warning: true,
  },
  {
    name: "Fatou Sall",
    phone: "784561230",
    gender: "Femme",
    area: "Urbain",
    signed: true,
    warning: false,
  },
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ScanText className="size-4.5" />
            </div>
            <span className="text-base font-semibold tracking-tight">
              ACCEENT
            </span>
            <Badge variant="secondary" className="hidden sm:inline-flex">
              Extraction
            </Badge>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a
              href="#comment-ca-marche"
              className="transition-colors hover:text-foreground"
            >
              Comment ça marche
            </a>
            <a
              href="#fonctionnalites"
              className="transition-colors hover:text-foreground"
            >
              Fonctionnalités
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              nativeButton={false}
              render={<Link href="/login" />}
              className="hidden sm:inline-flex"
            >
              Se connecter
            </Button>
            <Button
              size="sm"
              nativeButton={false}
              render={<Link href="/dashboard" />}
            >
              Ouvrir l&apos;application
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b bg-gradient-to-b from-muted/40 via-background to-background">
          <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-72 max-w-3xl rounded-full bg-primary/5 blur-3xl" />

          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="mx-auto max-w-3xl space-y-6 text-center">
              <Badge
                variant="outline"
                className="mx-auto gap-1.5 px-3 py-1 text-xs"
              >
                <Sparkles className="size-3.5 text-primary" />
                Propulsé par Gemini • Export Excel instantané
              </Badge>

              <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
                Numérisez vos fiches de présence en quelques secondes
              </h1>

              <p className="mx-auto max-w-2xl text-base text-muted-foreground sm:text-lg">
                Importez la photo ou le scan d&apos;une fiche papier, vérifiez
                les informations des participants extraites automatiquement et
                exportez un fichier Excel propre.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={<Link href="/dashboard" />}
                >
                  Extraire une fiche
                  <ArrowRight className="size-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/dashboard?tab=list" />}
                >
                  <Users className="size-4" />
                  Voir les participants
                </Button>
              </div>
            </div>

            {/* Visual workflow preview */}
            <div className="mx-auto mt-14 max-w-5xl">
              <Card className="border shadow-sm">
                <CardHeader className="border-b bg-muted/30 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
                      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
                      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">
                      Aperçu du flux d&apos;extraction (exemple fictif)
                    </span>
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    >
                      Prêt
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="grid gap-5 p-5 lg:grid-cols-[260px_1fr] lg:items-center">
                  {/* Mock sheet input */}
                  <div className="rounded-xl border border-dashed bg-muted/30 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">
                        fiche-presence.jpg
                      </span>
                      <Badge variant="secondary">Scan</Badge>
                    </div>
                    <div className="mt-4 space-y-2 rounded-lg border bg-background p-3">
                      <div className="h-2.5 w-2/3 rounded bg-muted" />
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        <div className="h-2 rounded bg-muted/80" />
                        <div className="h-2 rounded bg-muted/80" />
                        <div className="h-2 rounded bg-muted/80" />
                        <div className="h-2 rounded bg-muted/80" />
                      </div>
                      <div className="h-2 w-full rounded bg-muted/60" />
                      <div className="h-2 w-5/6 rounded bg-muted/60" />
                      <div className="h-2 w-11/12 rounded bg-muted/60" />
                    </div>
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      Tableau détecté automatiquement
                    </div>
                  </div>

                  {/* Mock extracted table */}
                  <div className="overflow-x-auto rounded-xl border">
                    <div className="grid grid-cols-[1.4fr_1fr_0.8fr_0.8fr_0.8fr] gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
                      <span>Prénom / Nom</span>
                      <span>Téléphone</span>
                      <span>Sexe</span>
                      <span>Milieu</span>
                      <span className="text-right">Statut</span>
                    </div>
                    <div className="divide-y text-xs sm:text-sm">
                      {SAMPLE_PREVIEW_ROWS.map((row) => (
                        <div
                          key={row.name}
                          className={`grid grid-cols-[1.4fr_1fr_0.8fr_0.8fr_0.8fr] items-center gap-2 px-3 py-2.5 ${
                            row.warning
                              ? "bg-amber-50/70 dark:bg-amber-950/20"
                              : ""
                          }`}
                        >
                          <span className="truncate font-medium">
                            {row.name}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {row.phone}
                          </span>
                          <span>
                            <Badge variant="outline">{row.gender}</Badge>
                          </span>
                          <span className="text-muted-foreground">
                            {row.area}
                          </span>
                          <div className="flex justify-end">
                            {row.warning ? (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              >
                                À vérifier
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                              >
                                Signé
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="comment-ca-marche"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="mx-auto max-w-2xl space-y-2 text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Comment ça marche
            </h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              Un processus en 3 étapes, pensé pour être utilisé sans formation.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <Card key={step.number} className="relative">
                  <CardHeader>
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="size-5" />
                      </div>
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {step.number}
                      </span>
                    </div>
                    <CardTitle>{step.title}</CardTitle>
                    <CardDescription>{step.description}</CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Features */}
        <section
          id="fonctionnalites"
          className="border-t bg-muted/20 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl space-y-2 text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Pensé pour la fiabilité terrain
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                Tout le nécessaire pour transformer des feuilles manuscrites en
                données exploitables.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card key={feature.title}>
                    <CardHeader>
                      <div className="mb-1 flex size-9 items-center justify-center rounded-lg bg-muted text-foreground">
                        <Icon className="size-4.5" />
                      </div>
                      <CardTitle>{feature.title}</CardTitle>
                      <CardDescription>{feature.description}</CardDescription>
                    </CardHeader>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-6 rounded-2xl bg-primary px-6 py-10 text-center text-primary-foreground sm:flex-row sm:px-10 sm:text-left">
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                Prêt à automatiser la saisie de vos fiches ?
              </h2>
              <p className="text-sm text-primary-foreground/80">
                Importez votre première fiche de présence et obtenez votre
                tableau Excel en quelques secondes.
              </p>
            </div>
            <Button
              size="lg"
              variant="secondary"
              nativeButton={false}
              render={<Link href="/dashboard" />}
              className="shrink-0"
            >
              Commencer maintenant
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <span>
            ACCEENT — Extraction des fiches de présence et de consentement
          </span>
          <Link
            href="/dashboard"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Accéder au tableau de bord
          </Link>
        </div>
      </footer>
    </div>
  );
}
