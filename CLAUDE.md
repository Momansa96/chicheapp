# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## État du dépôt

**Étapes 0 et 1 codées ; Étape 1 non validée** — son critère de sortie exige un test sur une vraie conversation WhatsApp, qui n'a pas été fait. Next.js 16 (App Router, Turbopack) + TypeScript + Tailwind 4.

Routes existantes :

| Route | Rôle |
|---|---|
| `/` | landing + création d'un chiche (session anonyme silencieuse) |
| `/c/[slug]` | page publique du répondant — SSR, OG, `anon` strict |
| `/c/[slug]/opengraph-image` | image OG dynamique (`next/og`) |
| `/r/[slug]?t=<owner_token>` | résultats de l'initiateur, hors session |

`/r/*` est délibérément hors de `/app` : c'est le seul écran accessible sans session, et il ne doit jamais tomber sous le scope du service worker de l'Étape 3 — des résultats servis depuis le cache seraient périmés par construction.

Pas encore construit : le shell `/app` (Étape 3), le dashboard et Realtime (Étape 2), le service worker, les notifications.

**`chiche-plan.md` fait autorité** sur l'architecture, le schéma SQL, les règles de sécurité et l'ordre d'implémentation. À lire avant toute décision structurante ; à mettre à jour quand une décision change (notamment §11 « Décisions restantes »).

## Commandes

```bash
npm run dev              # serveur de dev
npm run build            # build de production
npm run lint             # eslint
npm run typecheck        # tsc --noEmit
npm run verify:etape-0   # vérifie le critère de sortie de l'Étape 0 (voir plus bas)
```

Il n'y a pas encore de framework de test — en ajouter un quand l'Étape 1 introduit de la logique testable.

`npm audit` remonte des vulnérabilités « high » : elles sont toutes dans la chaîne dev transitive (eslint, postcss), aucune sur le chemin runtime. `npm audit fix --force` ferait passer eslint en v10 et casserait `eslint-config-next` — ne pas le lancer sans raison.

## Base de données

Les migrations sont dans `supabase/migrations/`, numérotées et à appliquer dans l'ordre. Elles transcrivent §6 et §7 du plan — les modifier là, jamais en éditant à la main dans le dashboard Supabase.

`npm run verify:etape-0` (script `scripts/verify-etape-0.mjs`) exécute le critère de sortie de l'Étape 0 contre le projet Supabase de `.env.local` : les deux RPC répondent depuis un client `anon`, et `select * from challenges` en anonyme renvoie zéro ligne. **Le relancer après toute modification de RLS ou des fonctions `security definer`** — c'est le filet qui détecte une fuite de données avant qu'elle parte en production.

Prérequis côté Supabase : activer « Anonymous sign-ins » (Authentication > Sign In / Providers), sans quoi `signInAnonymously()` échoue et aucun chiche ne peut être créé.

Il y a **trois** portes `security definer`, pas deux : `get_challenge_by_slug` et `submit_response` (§7) pour le répondant, plus `get_results_by_token` (migration 0004) pour l'écran de résultats hors session. Cette troisième n'est pas dans le plan — elle découle du §8 étape 5, que les policies RLS ne peuvent pas servir puisqu'elles exigent un `auth.uid()` justement absent dans ce cas.

## Ce qu'est le produit

PWA mobile-first : un initiateur crée un « chiche » (question/invitation), le partage via WhatsApp/Instagram, et voit les réponses arriver. **Le répondant ne crée jamais de compte.**

## Architecture — les invariants

Ce ne sont pas les détails d'un framework, ce sont les contraintes qui font que le produit fonctionne ou pas. Les enfreindre produit des bugs coûteux à diagnostiquer.

**Deux surfaces disjointes, à ne jamais confondre :**

| | Shell installé (initiateur) | Page publique (répondant) |
|---|---|---|
| Route | `/app/*` | `/c/[slug]` |
| Rendu | Client, session persistante | SSR one-shot |
| Service worker | Oui, scope `/app` | **Jamais** |
| Auth | Session Supabase | Aucune |

1. **Le service worker ne doit jamais intercepter `/c/*`.** Scope strict sur `/app`. Un chiche servi depuis le cache = compteur périmé ou page vide chez le répondant.
2. **`/c/[slug]` doit être rendu côté serveur avec des balises OG dynamiques.** Les crawlers WhatsApp/Instagram/iMessage n'exécutent pas JS ; sans SSR, le lien partagé s'affiche comme une carte vide et la conversion meurt. C'est la raison d'être du choix Next.js. Image OG générée via `@vercel/og` sur `/c/[slug]/opengraph-image`.
3. **Le slug est une frontière de sécurité**, pas un identifiant cosmétique : `nanoid(10)`.
4. **Aucune policy RLS pour le rôle `anon`.** Une policy `SELECT` sur `challenges` pour `anon`, même en `using (true)`, expose tous les chiches de tous les utilisateurs via l'API Supabase. Tout accès public passe exclusivement par les fonctions `security definer` `get_challenge_by_slug()` et `submit_response()`, qui contrôlent les colonnes exposées. Toute nouvelle fonction `security definer` doit porter `set search_path = public`.
5. **Corollaire du point 4 :** `anon` ne peut pas s'abonner à Realtime. Le compteur live de la page publique se fait par refetch + polling (~5 s). Realtime n'existe que côté initiateur authentifié.
6. **`owner_id` n'est jamais nul.** `signInAnonymously()` crée une vraie ligne `auth.users` ; la conversion en compte réel (OTP) conserve le même UUID, donc aucune migration de données. `owner_token` existe en plus pour franchir la frontière de stockage Safari ↔ PWA installée sur iOS.
7. **Auth par OTP 6 chiffres, jamais magic link** : un lien cliqué dans un mail s'ouvre dans le navigateur par défaut, pas dans la PWA installée.

Le schéma SQL complet, les policies et le corps des fonctions sont dans `chiche-plan.md` §6–§7 — les migrations dans `supabase/migrations/` en sont la transcription.

**Trois clients Supabase, un par contexte — choisir le bon n'est pas cosmétique :**

| Fichier | Contexte | Session |
|---|---|---|
| `src/lib/supabase/client.ts` | shell `/app/*`, navigateur | cookies, persistante |
| `src/lib/supabase/server.ts` | shell `/app/*`, SSR & Route Handlers | cookies |
| `src/lib/supabase/public.ts` | **page publique `/c/[slug]`** | aucune, `anon` strict |

Utiliser `client.ts`/`server.ts` sur `/c/[slug]` ferait diverger le rendu SSR selon le visiteur — donc selon ce que voit le crawler WhatsApp. Sur cette route, `public.ts` et les deux RPC uniquement.

`src/proxy.ts` (convention Next 16, ex-`middleware.ts`) rafraîchit la session ; son `matcher` est limité à `/app/:path*` et doit le rester.

## Vocabulaire — à respecter dans l'UI *et* dans le code

Le nom du produit est le libellé du bouton. Ce vocabulaire est figé :

| Terme | Sens |
|---|---|
| **un chiche** | l'objet créé et partagé (ne pas dire « challenge » dans l'UI) |
| **lancer un chiche** | action de l'initiateur |
| **relever un chiche** | action du répondant |
| **Chiche !** | bouton d'acceptation |
| **Une autre fois** | bouton de refus — jamais « Non » |

Nuance : les tables SQL s'appellent `challenges` / `responses` (§6), mais toute chaîne visible par l'utilisateur emploie le vocabulaire ci-dessus, en français.

## Arbitrage en cas de doute

**Le coût de participation du répondant doit rester proche de zéro.** C'est la contrainte qui tranche les décisions produit ambiguës. Corollaire : on ne demande jamais un compte avant d'avoir livré de la valeur.

Non-objectifs explicites (garde-fous anti-scope) : pas de monétisation au lancement, pas de feed public, pas d'app native, pas de backend Express séparé (Supabase + Route Handlers suffisent).