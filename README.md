# ACCEENT Extraction

Application web d'extraction OCR des **fiches de présence et de consentement** (Consortium Jeunesse Sénégal / ACCEENT) via Gemini, avec validation en ligne, persistance PostgreSQL (Supabase + Prisma 7), export Excel, authentification Supabase et contrôle d'accès par rôle (`ADMIN` / `AUTHOR`).

## Pile technique

- **Framework** : Next.js 16 (App Router, `cacheComponents`, `partialPrefetching`, React Compiler) & React 19
- **Langage & Validation** : TypeScript, Zod 4
- **UI & Styles** : Tailwind CSS 4, `shadcn/ui` (`@base-ui/react`), Lucide Icons
- **Base de données & Auth** : Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`) & PostgreSQL via Prisma ORM 7 (`@prisma/adapter-pg`)
- **OCR & Export** : `@google/genai`, `write-excel-file`

## Structure du projet

```text
prisma/
├── migrations/                  # Migrations SQL Prisma (PostgreSQL / Supabase)
└── schema.prisma                # Modèles AttendanceSession, Participant, User, Role, AssistantConversation, AssistantMessage, AiRequestLog
src/
├── proxy.ts                     # Proxy Next.js 16 (rafraîchissement session & protection des routes)
├── app/                         # Routes App Router uniquement (pages fines + API handlers)
│   ├── page.tsx                 # Page d'accueil publique
│   ├── login/ & signup/         # Authentification
│   ├── auth/                    # Confirmation e-mail & déconnexion
│   ├── (dashboard)/             # Groupe de routes authentifiées (invisible dans l'URL)
│   │   ├── dashboard/           # Redirection intelligente selon le rôle (/dashboard)
│   │   ├── author/              # Espace Auteur (/author)
│   │   └── admin/               # Espace Admin (/admin) + /admin/users
│   └── api/                     # Endpoints REST (/extract, /assistant, /participants/*, /admin/users/*)
├── features/                    # Code métier regroupé par domaine
│   ├── auth/components/         # Formulaire d'authentification & client de connexion
│   ├── assistant/               # Assistant IA Gemini (chat & contexte métier sécurisé par rôle)
│   ├── participants/            # Extraction, révision, tableau, corbeille, schémas Zod & filtres Prisma
│   └── admin/components/        # Gestion des utilisateurs et des rôles
├── components/
│   ├── ui/                      # Primitives shadcn/ui
│   ├── layout/                  # Shell principal avec barre latérale responsive
│   └── shared/                  # Helpers et composants génériques (chargement, styles de formulaires)
└── lib/                         # Infrastructure transversale (Prisma, Gemini, helpers API, Supabase)
```

### Conventions d'architecture

- Garder `src/app/` fin : les pages vérifient la session/rôle et délèguent le rendu aux composants de `src/features/<domaine>/`.
- Éviter les imports croisés entre domaines dans `src/features/` : placer les éléments réutilisables dans `src/components/shared/` ou `src/lib/`.
- Ajouter de nouvelles primitives `shadcn/ui` via `pnpm dlx shadcn@latest add <composant>` (les alias de `components.json` sont conservés).

## Routes et rôles

| Route | Accès | Description |
| --- | --- | --- |
| `/` | Public | Page de présentation et aperçu de l'outil |
| `/login`, `/signup` | Public | Connexion et création de compte (le 1er utilisateur créé devient `ADMIN`, les suivants `AUTHOR`) |
| `/dashboard` | Authentifié | Redirige automatiquement vers `/admin` ou `/author` en conservant `?tab=` |
| `/author` | `AUTHOR` | Extraction OCR, gestion et export de ses propres participants, corbeille personnelle |
| `/admin` | `ADMIN` | Vue globale (`Tous` / `Mes participants`), gestion, export Excel et corbeille |
| `/admin/users` | `ADMIN` | Attribution des rôles (`ADMIN` / `AUTHOR`) et suppression des comptes |

## Variables d'environnement requises

Configurer ces variables dans `.env.local` (non versionné) :

- `DATABASE_URL` : URL PostgreSQL (pooler) utilisée par Prisma Client
- `DIRECT_URL` : URL PostgreSQL directe utilisée pour les migrations Prisma
- `NEXT_PUBLIC_SUPABASE_URL` : URL du projet Supabase
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` : Clé publique (publishable) Supabase
- `SUPABASE_SECRET_KEY` : Clé secrète serveur Supabase (suppression complète des comptes Auth)
- `GEMINI_API_KEY` : Clé API Gemini pour l'extraction OCR (ou `GEMINI_MODEL` en option)

## Commandes utiles

```powershell
pnpm dev                          # Serveur de développement
pnpm exec tsc --noEmit            # Vérification TypeScript
pnpm lint                         # Vérification ESLint
pnpm build                        # Build de production Next.js
pnpm exec prisma migrate deploy   # Appliquer les migrations en base
```
