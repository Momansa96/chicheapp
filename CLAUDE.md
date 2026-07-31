# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## État du dépôt

Next.js 16 (App Router, Turbopack) + TypeScript + Tailwind 4, déployé sur Vercel, base Supabase.

État de validation au 2026-07-28 :

| Étape | Code | Validation |
|---|---|---|
| 0 — Fondations | fait | **validée** (`npm run verify:etape-0`, 18/18 contre la vraie base) |
| 1 — Boucle verticale | fait | **validée** : aperçu WhatsApp sur mobile, et un tiers a répondu depuis son téléphone sans rien installer |
| 2 — Compte & dashboard | fait | **reportée** — exige un SMTP maison, le plan gratuit Supabase ne permet pas de personnaliser les templates |
| 3 — Shell PWA | fait | **validée** : installation, service worker, et `/c/*` jamais servi depuis le cache (compteur vivant sur téléphone) |
| 4 — Push | fait | **validée de bout en bout** : abonnement, drainage par cron, notification reçue sur téléphone |
| 5 — Type 1-to-1 | fait | vue passer en production |
| 6 — Polish | fait | — |

Routes existantes :

| Route | Rôle |
|---|---|
| `/` | landing + création (session anonyme silencieuse) |
| `/c/[slug]` | page publique du répondant — SSR, OG, `anon` strict |
| `/c/[slug]/opengraph-image` | image OG dynamique (`next/og`) |
| `/r/[slug]?t=<owner_token>` | résultats de l'initiateur, hors session |
| `/app` | dashboard « Mes chiches » + offre d'installation |
| `/app/compte` | conversion / connexion par OTP 6 chiffres |
| `/app/c/[slug]` | détail d'un chiche, résultats en Realtime |

`/r/*` est délibérément hors de `/app` : c'est le seul écran accessible sans session, et il ne doit jamais tomber sous le scope du service worker — des résultats servis depuis le cache seraient périmés par construction.

**Les six étapes du plan sont codées, et les décisions §11.2 et §11.3 sont tranchées.** Ce qui reste est de la validation humaine (voir plus haut).

Le §11.3 est réglé **en base**, dans `submit_response` (migration 0007). Ne pas déplacer cette limite vers un middleware Next : le répondant appelle l'endpoint REST de Supabase directement depuis son navigateur, notre serveur n'est pas sur le chemin. Trois plafonds glissants sur une heure — 8 par (IP, chiche), 40 par IP, 300 par chiche — délibérément larges, parce qu'un faux positif coûte plus cher qu'un faux négatif : le NAT des opérateurs mobiles met plusieurs répondants légitimes derrière une même IP, et c'est exactement le trafic viral qu'on veut. À revoir avec du trafic réel. Aucune IP n'est stockée en clair : `md5(ip + sel)` et rétention d'une heure.

Le §11.2 a été tranché **sans repli mail**. Ne pas le rouvrir sans raison : le push ne demande pas d'installation sur desktop ni sur Android en navigateur — seul iOS l'exige, depuis Safari 16.4. La population sans notification se réduit donc aux initiateurs iOS qui refusent l'installation, qui sont aussi ceux qui n'ont ni installé ni créé de compte. L'interface ne leur promet rien.

## Notifications

Le batching n'est pas une optimisation, c'est une exigence du plan : 15 réponses ne doivent produire qu'une notification. D'où un drainage par tâche planifiée (Supabase > Cron, toutes les minutes → Edge Function `envoyer-digests`) et non un trigger par ligne, qui ne saurait pas agréger. `responses.notified_at` tient lieu de file, et `reclamer_digests()` réclame et marque dans la même instruction — deux exécutions concurrentes ne peuvent pas notifier deux fois.

**`notified_at` ne dit pas ce que l'initiateur a lu**, seulement que le digest est parti. La pastille de non-lu du tableau de bord s'appuie donc sur `challenges.seen_at` (migration 0012), écrite par `MarquerVu` depuis l'écran de détail — le seul endroit où l'on sait que quelqu'un lit vraiment ses réponses. Réutiliser `notified_at` éteindrait la pastille à l'envoi de la notification, c'est-à-dire pile au moment où elle doit s'allumer. Le marquage se fait trois fois — ouverture, passage en arrière-plan, départ de l'écran — pour couvrir les réponses arrivées par Realtime pendant la lecture.

`supabase/functions/envoyer-digests/message.ts` construit le message ; `index.ts` l'envoie. Garder cette séparation : elle rend le digest testable sans réseau et survivrait à l'ajout d'un canal.

**`Notification.permission` ne dit pas si l'abonnement existe côté serveur.** La permission vit sur l'appareil, la ligne `push_subscriptions` est indexée sur `user_id` : les deux divergent dès que l'identité anonyme change, que l'Edge Function purge l'abonnement sur un 404/410, ou qu'une écriture échoue. `ActiverNotifications` s'est longtemps fié à la permission seule — il affichait « Notifications activées » à un utilisateur qui ne recevrait jamais rien, et ne réaffichait jamais son bouton. Le symptôme est un silence complet, sans erreur ni trace : l'Edge Function fait `continue` quand elle ne trouve aucun abonnement. D'où la réconciliation au montage, contre `enregistrer_abonnement_push`. **Diagnostic** : comparer `challenges.owner_id` et `push_subscriptions.user_id` ; deux identités différentes expliquent tout.

Mise en service (côté dashboard, hors code) : `npm run vapid` pour générer les clés, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` dans l'app, `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` en secrets d'Edge Function, puis planifier la fonction chaque minute. Changer les clés VAPID invalide tous les abonnements existants.

**Le job cron doit porter un en-tête `Authorization: Bearer <service_role>`.** Sans lui l'Edge Function répond `401` et aucune notification ne part — alors que l'onglet Jobs affiche « Succeeded » à chaque exécution. Ce statut ne décrit que le `select net.http_post(...)`, et `pg_net` étant asynchrone, il rend la main en quelques millisecondes sans attendre la réponse. Une durée de 2 à 16 ms est justement le signe qu'aucun appel HTTP n'a été attendu. Les vraies réponses sont dans `net._http_response` :

```sql
select status_code, left(content, 200), created
from net._http_response order by created desc limit 10;
```

**Le job doit porter `timeout_milliseconds := 30000`.** Le défaut de `pg_net` est de 1000 ms, or l'Edge Function importe `web-push` et `supabase-js` depuis npm : un démarrage à froid dépasse la seconde, et une invocation sur deux expirait. Deux conséquences, et la seconde est la grave. D'abord `net._http_response` — l'outil de diagnostic désigné juste au-dessus — perdait une réponse sur deux, en n'enregistrant qu'un `status_code` nul et un `error_msg` de timeout. Ensuite `reclamer_digests()` marque les lignes notifiées **avant** les envois : si l'isolat est interrompu à la déconnexion du client, les réponses sont réclamées et les notifications ne partent jamais, sans laisser de trace. Symptôme trompeur : `notified_at` renseigné à la seconde près après un cron dont la réponse est nulle.

Pour vérifier que le drainage tourne sans se mentir : créer une réponse, attendre plus de 3 minutes (fenêtre de silence) **plus** un cycle de cron, puis appeler la fonction **une seule fois**. `digests: 0` prouve que le cron a réclamé avant vous. Appeler plus tôt, ou en boucle, réclame soi-même et fabrique un faux succès.

## Ajouter un type de chiche

`src/lib/types-chiche.ts` rassemble tout ce qui distingue un type d'un autre : libellés, et trois drapeaux de comportement (`nominatif`, `preuveSociale`, `polling`). Un nouveau type se déclare là, plus une migration étendant le `check` de `challenges.type` et une valeur dans `ChicheType`. Ne toucher aux composants que si le type demande une interaction réellement nouvelle — un sondage de créneaux aura besoin de plus que deux boutons, un « chiche ouvert » n'est qu'un jeu de libellés. Le modèle de données ne bouge pas : `answer` est du texte libre.

## Déploiement

Variables sur Vercel : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. `NEXT_PUBLIC_SITE_URL` est facultative — `siteUrl()` retombe sur l'URL du déploiement courant en preview et sur le domaine de production en production. Ne pas figer `NEXT_PUBLIC_SITE_URL` sur le domaine de prod dans l'environnement Preview : les liens partagés depuis un preview pointeraient alors vers une prod qui n'a pas le chiche.

**`chiche-plan.md` fait autorité** sur l'architecture, le schéma SQL, les règles de sécurité et l'ordre d'implémentation. À lire avant toute décision structurante ; à mettre à jour quand une décision change (notamment §11 « Décisions restantes »).

## Commandes

```bash
npm run dev              # serveur de dev
npm run build            # build de production
npm run lint             # eslint
npm run typecheck        # tsc --noEmit
npm run verify:etape-0   # vérifie le critère de sortie de l'Étape 0 (voir plus bas)
npm run icons            # régénère le jeu d'icônes PWA depuis le tracé de la mascotte
```

Il n'y a pas encore de framework de test — en ajouter un quand l'Étape 1 introduit de la logique testable.

`npm audit` remonte des vulnérabilités « high » : elles sont toutes dans la chaîne dev transitive (eslint, postcss), aucune sur le chemin runtime. `npm audit fix --force` ferait passer eslint en v10 et casserait `eslint-config-next` — ne pas le lancer sans raison.

## Base de données

Les migrations sont dans `supabase/migrations/`, numérotées et à appliquer dans l'ordre. Elles transcrivent §6 et §7 du plan — les modifier là, jamais en éditant à la main dans le dashboard Supabase.

`npm run verify:etape-0` (script `scripts/verify-etape-0.mjs`) exécute le critère de sortie de l'Étape 0 contre le projet Supabase de `.env.local` : les deux RPC répondent depuis un client `anon`, et `select * from challenges` en anonyme renvoie zéro ligne. **Le relancer après toute modification de RLS ou des fonctions `security definer`** — c'est le filet qui détecte une fuite de données avant qu'elle parte en production.

Prérequis côté Supabase : activer « Anonymous sign-ins » (Authentication > Sign In / Providers), sans quoi `signInAnonymously()` échoue et aucun chiche ne peut être créé.

Il y a **cinq** portes `security definer`, pas deux : `get_challenge_by_slug` et `submit_response` (§7) pour le répondant, plus `get_results_by_token` (migration 0004) pour l'écran de résultats hors session. Cette troisième n'est pas dans le plan — elle découle du §8 étape 5, que les policies RLS ne peuvent pas servir puisqu'elles exigent un `auth.uid()` justement absent dans ce cas.

La quatrième, `enregistrer_abonnement_push` (migration 0009), est ouverte à `authenticated` et non à `anon`. Elle existe parce que `push_subscriptions.endpoint` est unique alors que la policy est en `using (user_id = auth.uid())` : quand l'identité anonyme change, le nouvel utilisateur retombe sur la ligne de l'ancien, invisible sous RLS, et l'`upsert` échoue en **42501** — vérifié contre la vraie base. Un `endpoint` identifie un appareil, pas une personne ; qui tient la session sur cet appareil reprend la ligne.

La cinquième, `stats_globales` (migration 0013), sert le tableau de bord de fondateur (`plan-stats.md`). Elle est ouverte à `authenticated` et révoquée sur `anon`, mais le grant ne suffit pas à la protéger : ce qu'elle renvoie est global, tous utilisateurs confondus, alors que toute session anonyme est `authenticated`. **Le contrôle d'accès est donc dans son corps** — un `raise exception 'acces_refuse'` si `auth.uid()` n'est pas dans la table `admins`. C'est le seul endroit possible : les grants ne connaissent pas la session de l'appelant. `verify:etape-0` teste les deux refus, la porte et le garde. Le tableau de bord ne se peuple qu'en insérant une ligne dans `admins` à la main, depuis le SQL editor ; aucune policy d'écriture n'existe sur cette table.

## Clore et supprimer — deux gestes, jamais un seul

`status = 'closed'` et la suppression répondent à deux situations différentes, et l'interface doit continuer d'offrir les deux.

**Clore laisse le lien vivant.** `get_challenge_by_slug` ne filtre **pas** sur le statut — seul `submit_response` refuse d'écrire sur un chiche clos ou expiré. Le répondant qui rouvre la conversation lit donc « Ce chiche est clos » au lieu de tomber sur une page d'erreur. Ne pas ajouter ce filtre à la lecture « par symétrie » : ce serait rendre un lien déjà partagé indistinguable d'un lien mort.

**Supprimer tue le lien** (policy `delete`, migration 0011). Réservé au ménage : passé une vingtaine de chiches le tableau de bord n'est plus consultable.

**Piège structurel : une écriture refusée par RLS ne lève aucune erreur.** Elle touche zéro ligne et rend un succès. Une policy manquante ou une ligne qui ne vous appartient pas se manifeste alors par un chiche qui disparaît de l'écran puis réapparaît au rechargement, sans trace ni message. D'où le `.select()` de contrôle sur chaque écriture de `src/lib/chiche.ts` (`garantirLigneTouchee`) — **le garder sur toute nouvelle écriture**. Corollaire côté test : on vérifie la survie de la ligne, jamais le retour de l'appel (c'est ce que fait la vérification « un autre utilisateur authentifié ne peut pas supprimer ce chiche » de `verify:etape-0`).

Côté interface, la confirmation est asymétrique et c'est délibéré : un chiche sans réponse est supprimé tout de suite avec une annulation de 5 s, un chiche avec réponses passe par un dialogue explicite puis part immédiatement. Confirmer systématiquement entraîne à valider sans lire ; et différer *après* une confirmation explicite est pire que ne rien différer, parce qu'on ferme l'app juste après et que le chiche reviendrait. La suppression différée est donc vidée au passage en arrière-plan et à la navigation — un `setTimeout` meurt avec l'onglet.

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
3. **Jamais de `robots: noindex` générique sur `/c/[slug]`.** Les crawlers Facebook et WhatsApp le respectent et refusent alors de produire le moindre aperçu — le lien partagé s'affiche nu. L'erreur a été commise et corrigée le 2026-07-28 ; elle est invisible en test local et ne se voit que dans une vraie conversation. Pour tenir les chiches hors des moteurs, viser uniquement `googleBot`, que les crawlers d'aperçu ignorent. Corollaire de test : **WhatsApp Web n'affiche pas les aperçus** que l'application mobile affiche — toujours valider depuis un téléphone, et avec un slug neuf, WhatsApp mettant en cache l'absence d'aperçu par URL.
4. **L'aperçu WhatsApp est une course.** Il se fabrique pendant que l'utilisateur tape son message et se perd s'il envoie avant qu'il soit prêt — or le §8 enchaîne création puis partage immédiat. D'où deux dispositifs qui n'ont l'air de rien : l'en-tête `s-maxage` sur `opengraph-image` (sans lui Satori recalcule l'image à chaque appel, 1 à 2 s) et les deux `fetch()` de préchauffage au montage de `Resultats.tsx`, qui lancent la génération pendant que l'utilisateur lit l'écran. **Ne pas les supprimer** : ils ressemblent à du code mort, ils sont la différence entre un aperçu et un lien nu. Mesuré en production : 1,7 s → 0,24 s.
5. **Le slug est une frontière de sécurité**, pas un identifiant cosmétique : `nanoid(10)`.
6. **Aucune policy RLS pour le rôle `anon`.** Une policy `SELECT` sur `challenges` pour `anon`, même en `using (true)`, expose tous les chiches de tous les utilisateurs via l'API Supabase. Tout accès public passe exclusivement par les fonctions `security definer` `get_challenge_by_slug()` et `submit_response()`, qui contrôlent les colonnes exposées. Toute nouvelle fonction `security definer` doit porter `set search_path = public`.

   **Corollaire non évident : `revoke ... from public` ne ferme rien.** Supabase accorde `execute` sur les fonctions du schéma `public` à `anon` et `authenticated` **nominativement**, par privilèges par défaut — et révoquer `public` ne retire pas un grant nominatif. Une fonction interne reste donc appelable avec la clé anon, qui est publique par construction. `reclamer_digests` l'a été de l'étape 4 au 2026-07-29 : n'importe qui pouvait réclamer les digests de tous les utilisateurs, ce qui les marque notifiés sans rien envoyer et étouffe leurs notifications, tout en renvoyant `owner_id`, `slug`, `title` et les prénoms des répondants. Toute fonction non destinée au public doit être révoquée **nominativement sur `anon, authenticated`** (migration 0010), et `npm run verify:etape-0` le vérifie désormais.
7. **Corollaire du point 6 :** `anon` ne peut pas s'abonner à Realtime. Le compteur live de la page publique se fait par refetch + polling (~5 s). Realtime n'existe que côté initiateur authentifié.
8. **`owner_id` n'est jamais nul.** `signInAnonymously()` crée une vraie ligne `auth.users` ; la conversion en compte réel (OTP) conserve le même UUID, donc aucune migration de données. `owner_token` existe en plus pour franchir la frontière de stockage Safari ↔ PWA installée sur iOS.
9. **Auth par OTP 6 chiffres, jamais magic link** : un lien cliqué dans un mail s'ouvre dans le navigateur par défaut, pas dans la PWA installée.

Le schéma SQL complet, les policies et le corps des fonctions sont dans `chiche-plan.md` §6–§7 — les migrations dans `supabase/migrations/` en sont la transcription.

**Trois clients Supabase, un par contexte — choisir le bon n'est pas cosmétique :**

| Fichier | Contexte | Session |
|---|---|---|
| `src/lib/supabase/client.ts` | shell `/app/*`, navigateur | cookies, persistante |
| `src/lib/supabase/server.ts` | shell `/app/*`, SSR & Route Handlers | cookies |
| `src/lib/supabase/public.ts` | **page publique `/c/[slug]`** | aucune, `anon` strict |

Utiliser `client.ts`/`server.ts` sur `/c/[slug]` ferait diverger le rendu SSR selon le visiteur — donc selon ce que voit le crawler WhatsApp. Sur cette route, `public.ts` et les deux RPC uniquement.

`src/proxy.ts` (convention Next 16, ex-`middleware.ts`) rafraîchit la session ; son `matcher` est limité à `/app` et `/app/:path*`, et doit le rester.

**`apple-mobile-web-app-capable` vit dans le layout racine, le manifest non.** Les deux mécanismes sont distincts, et c'est le premier qui décide du mode standalone sur iOS. Tant qu'il manquait à la racine, « Sur l'écran d'accueil » déclenché depuis la landing produisait une icône qui rouvrait Safari avec sa barre : `navigator.standalone` restait faux, `lireEtatPush()` répondait « indisponible », et le bouton d'activation ne s'affichait jamais. L'utilisateur croyait avoir installé l'app et ne recevait rien, sans le moindre message — et c'est **indétectable depuis la page**, un marque-page mort étant indistinguable d'une visite Safari ordinaire. Corrigé le 2026-07-29. **Piège dans le piège :** `appleWebApp.capable` n'émet plus, depuis Next 16, que `<meta name="mobile-web-app-capable">` — la forme standardisée, que Safari n'honore que depuis iOS 17.4. La forme historique doit être ajoutée à la main via `other: { "apple-mobile-web-app-capable": "yes" }`, seul moyen offert par Next. Vérifier dans le HTML rendu, pas dans la configuration. `/app` ne s'en aperçoit pas — il tient son mode standalone du `display` du manifest. Le manifest, lui, ne doit pas suivre : élargir son `scope` ferait tomber `/c/[slug]` dans le périmètre de l'app installée. Corollaire : iOS enregistre l'**URL courante** et non le `start_url`, donc l'installation doit être lancée depuis `/app` pour que l'app s'ouvre sur le tableau de bord — c'est ce que dit le mode d'emploi de `InstallerApp`.

**Le service worker et le manifest ne vivent que sous `/app`.** Le worker est servi depuis `/sw.js` mais enregistré avec `scope: "/app"` — restreindre le scope sous le répertoire du script est autorisé, l'élargir aurait exigé un en-tête `Service-Worker-Allowed`. Le manifest est déclaré dans `src/app/app/layout.tsx` et non dans le layout racine, parce qu'un manifest ne s'applique qu'aux documents situés sous son `scope`.

**Corollaire à vérifier sur tout nouveau lien du shell : une navigation hors `scope` sort de l'app installée.** Le navigateur la rend avec sa barre d'URL en haut et sa barre d'outils en bas — Android l'ouvre dans un onglet incrusté, iOS bascule dans Safari. L'en-tête de `/app` pointait sur `/` pour « Lancer un chiche » : le geste central du produit éjectait donc de l'app à chaque fois, et la redirection post-création vers `/r/[slug]?t=…` — hors scope elle aussi — empêchait d'y revenir. D'où `/app/lancer`, qui rend le même `LancerForm` avec `destination="app"` et atterrit sur `/app/c/[slug]`. La landing garde le formulaire pour qui n'a rien installé. **Ne pas « corriger » ça en élargissant le `scope`** : `/c/[slug]` tomberait dans le périmètre de l'app, donc sous le service worker. Même raison pour `src/app/app/not-found.tsx`, distincte de la 404 racine dont le seul bouton mène à `/`.

Conséquence contre-intuitive à connaître avant de toucher à l'écran d'installation : `beforeinstallprompt` ne se déclenche que sur une page dans le scope du manifest, donc jamais sur `/r/[slug]`. C'est pourquoi l'offre d'installation vit dans `/app` alors que le §8 étape 6 la situe sur l'écran post-partage. Sur iOS, l'y mettre serait pire encore : « Sur l'écran d'accueil » épinglerait une URL contenant le `owner_token`.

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