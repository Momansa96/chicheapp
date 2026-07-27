# Chiche — Plan produit & technique

> Document de cadrage consolidé — 27 juillet 2026
> Statut : nom retenu, architecture tranchée, roadmap validée. Disponibilité du nom à vérifier.

---

## 1. Vision

Une PWA mobile-first permettant à n'importe qui de créer en quelques secondes un **lien-challenge** ludique (rendez-vous, sortie, événement, groupe), de le partager via WhatsApp/Instagram, et de voir les réponses arriver en temps réel — sans que le répondant n'ait besoin de créer de compte.

Le produit ne vend pas de la donnée, il vend un **moment de connexion** entre l'initiateur et ses interlocuteurs.

**Non-objectifs (garde-fous anti-dérive de scope) :**

- Pas de monétisation au lancement (publicité envisagée plus tard, une fois la traction établie)
- Pas de feed public, pas de réseau social
- Pas de lien avec Opino — produit indépendant
- Pas d'application native (iOS/Android) : la PWA installée est la cible

---

## 2. Nom & vocabulaire

**Chiche.**

Le nom n'est pas seulement l'enseigne : **c'est le bouton de réponse.** Le répondant ouvre le lien, lit la question, et tape « Chiche ! » pour accepter. Le nom de l'app est le mot que les gens prononcent pour dire oui.

**Vocabulaire produit (à figer dans l'UI et le code) :**

| Terme | Usage |
|---|---|
| **un chiche** | l'objet créé et partagé (remplace « challenge ») |
| **lancer un chiche** | action de l'initiateur |
| **relever un chiche** | action du répondant |
| **Chiche !** | libellé du bouton d'acceptation |
| **Une autre fois** | libellé du refus — jamais « Non », on ne ferme pas la porte |

**Identité visuelle :** le pois chiche. Forme ronde, beige, sympathique — remplit naturellement une icône circulaire d'écran d'accueil et reste lisible à 60 px. Sert aussi de mascotte pour les états vides et l'animation de confirmation.

**Domaine visé :** `chiche.app` en premier choix. Le TLD `.app` impose HTTPS par préchargement HSTS, ce qui colle exactement au besoin d'une PWA. Repli : `chiche.fr`.

---

## 3. Utilisateurs & asymétrie

| | Initiateur | Répondant |
|---|---|---|
| Compte requis | Différé (voir §8) | Jamais |
| Action | Lance un chiche, partage, consulte | Ouvre le lien, répond en 1 tap |
| Friction | Faible, et repoussée après la valeur | Quasi nulle |
| Surface | Shell PWA installé | Page publique, navigateur in-app |

Cette asymétrie est le moteur viral du produit. **Le coût de participation du répondant doit rester proche de zéro** — c'est la contrainte qui arbitre toutes les décisions produit en cas de doute.

---

## 4. Architecture : deux surfaces distinctes

Ce n'est pas « une app ». Ce sont deux surfaces qui ne partagent presque rien, et les confondre est la principale source de bugs prévisibles.

| | **Le shell installé** (initiateur) | **La page publique** (répondant) |
|---|---|---|
| Route | `/app/*` | `/c/[slug]` |
| Accès | Icône écran d'accueil | Lien WhatsApp, in-app browser |
| Rendu | Client, session persistante | SSR one-shot |
| Service worker | Oui (cache applicatif, push) | **Exclu — impérativement** |
| Auth | Session Supabase | Aucune |
| Balises OG | Sans objet | Critiques |

### Deux règles non négociables

**a) Le service worker ne doit jamais intercepter `/c/*`.**
Si un répondant reçoit une version cachée d'un chiche, il voit un compteur périmé ou une page vide. Le SW est scopé sur `/app` uniquement. C'est trois lignes de configuration, mais l'oublier produit un bug fantôme très coûteux à diagnostiquer.

**b) La page publique doit être rendue côté serveur avec des balises OpenGraph dynamiques.**
Le crawler de WhatsApp (comme ceux d'Instagram, iMessage, Discord) **n'exécute pas JavaScript**. Avec un SPA classique, le lien partagé s'affiche comme une carte vide. Or l'aperçu du lien est le premier facteur de conversion du répondant. C'est ce qui impose Next.js plutôt que Vite/CRA.

Corollaire : image OG générée dynamiquement avec la question du chiche dessus, via `@vercel/og` sur la route `/c/[slug]/opengraph-image`.

---

## 5. Stack — décisions tranchées

| Couche | Choix | Justification |
|---|---|---|
| Framework | **Next.js (App Router) sur Vercel** | SSR pour les balises OG, Route Handlers, image OG dynamique, déploiement en une commande |
| Backend dédié | **Aucun** | Supabase + Route Handlers Next couvrent tout le MVP. Un Express intermédiaire n'apporterait rien |
| DB / Auth / Realtime | **Supabase** (Postgres, Auth, Realtime, RLS) | — |
| Logique serveur sensible | **Fonctions Postgres `security definer`** | Voir §7 |
| Push | Web Push (VAPID) + Edge Function Supabase | — |
| Slug | `nanoid(10)` | ~64 bits d'entropie. Le slug est une frontière de sécurité (§7), pas un identifiant cosmétique |

**Décision explicitement écartée :** backend Express séparé. À rouvrir uniquement si une logique métier lourde apparaît (facturation, intégrations tierces).

---

## 6. Modèle de données

```sql
-- Un chiche
create table challenges (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  owner_token text not null,                      -- récupération hors session (voir §8)
  slug        text not null unique,
  type        text not null check (type in ('group', 'one_to_one')),
  title       text not null,
  config      jsonb not null default '{}',        -- options, créneaux, emoji
  status      text not null default 'open' check (status in ('open', 'closed')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz
);

create index on challenges (owner_id, created_at desc);

-- Une réponse (anonyme par construction)
create table responses (
  id           uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references challenges(id) on delete cascade,
  display_name text not null,                     -- prénom saisi, obligatoire
  answer       text not null,
  created_at   timestamptz not null default now()
);

create index on responses (challenge_id, created_at);

-- Abonnements push
create table push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
```

### Pourquoi `owner_id` n'est jamais nul

`signInAnonymously()` de Supabase crée une **vraie ligne dans `auth.users`** avec `is_anonymous = true`. L'initiateur sans compte a donc déjà un `owner_id` valide. La conversion en compte réel (`updateUser` avec email + OTP) **conserve le même UUID** : aucune migration de données, aucun rattachement a posteriori.

### Pourquoi `owner_token` existe quand même

Sur iOS, **la PWA installée dispose d'un stockage totalement séparé de Safari**. L'initiateur qui crée un chiche dans Safari puis installe l'app se retrouve dans un contexte vierge : session anonyme perdue, chiche introuvable. `owner_token` est le mécanisme de récupération qui franchit cette frontière — il voyage dans l'URL de résultats, que l'utilisateur peut se renvoyer ou coller dans le shell.

### `display_name` obligatoire

C'est le compromis anti-doublon retenu : prénom obligatoire + drapeau en `localStorage`. Ce n'est pas de la sécurité — quelqu'un de déterminé votera plusieurs fois — mais ça suffit à produire un compteur crédible entre amis, et le prénom est de toute façon nécessaire à l'intérêt social du produit (« Marie, Paul et Sofia sont chauds »).

---

## 7. Sécurité — le point le plus important

### Le piège RLS

Une policy `SELECT` sur `challenges` pour le rôle `anon`, **même avec `using (true)`**, permet à n'importe qui d'appeler l'API Supabase et de faire `select * from challenges` : tous les chiches de tous les utilisateurs sont exposés. RLS ne sait pas exprimer « seulement si tu connais le slug ».

### La solution : RLS en refus par défaut + fonctions `security definer`

Aucune policy publique. Tout accès anonyme passe par deux fonctions qui contrôlent exactement les colonnes exposées.

```sql
alter table challenges enable row level security;
alter table responses  enable row level security;
alter table push_subscriptions enable row level security;

-- L'initiateur authentifié voit et gère ses propres chiches
create policy "owner reads own challenges" on challenges
  for select to authenticated using (owner_id = auth.uid());

create policy "owner updates own challenges" on challenges
  for update to authenticated using (owner_id = auth.uid());

create policy "owner inserts own challenges" on challenges
  for insert to authenticated with check (owner_id = auth.uid());

-- L'initiateur lit les réponses de ses chiches (nécessaire aussi pour Realtime)
create policy "owner reads own responses" on responses
  for select to authenticated using (
    exists (
      select 1 from challenges c
      where c.id = responses.challenge_id and c.owner_id = auth.uid()
    )
  );

create policy "user manages own push subs" on push_subscriptions
  for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());
```

**Aucune policy pour `anon`.** Lecture et écriture publiques passent par :

```sql
create or replace function public.get_challenge_by_slug(p_slug text)
returns json
language sql
security definer
set search_path = public
stable
as $$
  select json_build_object(
    'title',      c.title,
    'type',       c.type,
    'config',     c.config,
    'status',     c.status,
    'created_at', c.created_at,
    'responses',  coalesce((
      select json_agg(
        json_build_object('name', r.display_name, 'answer', r.answer)
        order by r.created_at
      )
      from responses r where r.challenge_id = c.id
    ), '[]'::json)
  )
  from challenges c
  where c.slug = p_slug;
$$;

create or replace function public.submit_response(
  p_slug         text,
  p_display_name text,
  p_answer       text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_challenge_id uuid;
begin
  select id into v_challenge_id
  from challenges
  where slug = p_slug
    and status = 'open'
    and (expires_at is null or expires_at > now());

  if v_challenge_id is null then
    raise exception 'challenge_not_found';
  end if;

  if length(trim(p_display_name)) between 1 and 40 then
    insert into responses (challenge_id, display_name, answer)
    values (v_challenge_id, trim(p_display_name), p_answer);
  else
    raise exception 'invalid_name';
  end if;
end;
$$;

revoke all on function public.get_challenge_by_slug(text) from public;
revoke all on function public.submit_response(text, text, text) from public;
grant execute on function public.get_challenge_by_slug(text)          to anon, authenticated;
grant execute on function public.submit_response(text, text, text)    to anon, authenticated;
```

`set search_path = public` sur chaque fonction `security definer` : sans ça, un objet malveillant placé dans un schéma prioritaire peut détourner l'exécution avec les droits du propriétaire.

### Le répondant voit les autres réponses — c'est voulu

`get_challenge_by_slug` renvoie la liste des prénoms et réponses. C'est de la preuve sociale : voir « Paul et Sofia sont chauds » augmente fortement le taux de participation. À reconsidérer seulement si un type de chiche futur exige la confidentialité des votes.

### Conséquence sur le temps réel

Comme `anon` n'a **aucune** policy `SELECT`, il ne peut pas s'abonner à Realtime. Le compteur live de la page publique se fait donc par **refetch après soumission + polling léger** (5 s). Realtime n'est utilisé que côté initiateur authentifié, où les policies existent.

### À surveiller

`submit_response` est exposée publiquement : prévoir une limitation de débit (rate limit Supabase ou middleware Next sur la route publique) avant toute exposition large.

---

## 8. Parcours détaillés

### Initiateur

1. Arrive sur la landing → **« Lance un chiche »**, sans compte
2. Session anonyme créée silencieusement (`signInAnonymously`)
3. Configure : question, type, options
4. Lien généré → partage natif (Web Share API) vers WhatsApp/Instagram
5. Écran de résultats accessible immédiatement (via `owner_token`)
6. **C'est ici, et pas avant, qu'on propose l'installation + les notifications** : « Installe Chiche pour savoir dès que quelqu'un relève »
7. Création du compte réel par **OTP à 6 chiffres** → dashboard, Realtime

### Répondant

1. Clique le lien reçu → aperçu WhatsApp riche (titre + image OG)
2. Page publique, aucun login : contexte, question, réponses déjà reçues
3. Saisit son prénom, tape **« Chiche ! »** ou « Une autre fois »
4. Confirmation animée
5. **CTA de conversion : « Lance ton propre chiche »** → création sans friction

L'étape 5 est la boucle de croissance du produit. Elle est peu coûteuse précisément parce que la création ne demande pas de compte.

### Pourquoi le signup est différé

« Lance un chiche en quelques secondes » et « email + mot de passe + mail de confirmation » sont contradictoires. On demande le compte **après** avoir livré la valeur, au moment où l'utilisateur veut quelque chose en retour (les résultats, les notifications).

### Pourquoi OTP et non magic link

Un magic link cliqué depuis un mail s'ouvre dans le **navigateur par défaut, pas dans la PWA installée** : l'utilisateur se retrouve authentifié au mauvais endroit, et le shell reste déconnecté. Un code à 6 chiffres se saisit directement dans le shell, sans redirection. Même coût de développement (`signInWithOtp`), robustesse très supérieure.

---

## 9. Contraintes PWA / iOS

| Contrainte | Impact | Traitement |
|---|---|---|
| Pas de `beforeinstallprompt` sur iOS Safari | Impossible de déclencher l'installation par code | Écran d'instructions maison (« Partager → Sur l'écran d'accueil ») + détection de plateforme. Deux chemins à coder : prompt natif Android, tutoriel iOS |
| Web Push iOS exige l'installation sur l'écran d'accueil | Pas de push pour les non-installés | Assumé : l'installation est dans le parcours (§8, étape 6) |
| Stockage PWA séparé de Safari sur iOS | Session anonyme perdue à l'installation | `owner_token` + compte réel créé avant/pendant l'installation |
| L'autorisation push exige un geste utilisateur | Prompt refusé si déclenché au chargement | Bouton explicite, jamais au premier écran |
| iOS 16.4 minimum pour le Web Push | Fraction d'utilisateurs sans notifications | Détection de capacité + repli mail (à trancher, §11) |

**Configuration du manifest :**

- `start_url: "/app"` — jamais une route de chiche
- `display: "standalone"`
- `scope: "/app"` — le service worker n'existe que là

---

## 10. Roadmap

### Étape 0 — Fondations

- Projet Next.js (App Router) sur Vercel, projet Supabase
- Schéma complet (§6), RLS en refus par défaut, les deux fonctions `security definer` (§7)
- Session anonyme activée
- **Pas encore de service worker** — il n'a rien à mettre en cache et ne ferait que gêner

*Critère de sortie :* `get_challenge_by_slug` et `submit_response` fonctionnent depuis un client `anon`, et un `select * from challenges` en anonyme renvoie zéro ligne.

### Étape 1 — La boucle verticale complète (type « groupe »)

- Création sans compte → slug `nanoid(10)` → persistance
- Page publique `/c/[slug]` en SSR + balises OG + image OG dynamique
- Interaction de réponse (prénom + tap), animation de confirmation
- Écran de résultats via `owner_token`
- Partage natif (Web Share API)
- CTA « Lance ton propre chiche » sur l'écran de confirmation

*Critère de sortie :* un lien collé dans une vraie conversation WhatsApp affiche un aperçu correct, et un ami répond depuis son téléphone sans rien installer.

C'est la première version réellement testable, et elle valide la seule chose qui compte à ce stade : **est-ce que les gens cliquent et répondent.**

Le type « groupe » passe devant le 1-to-1 parce que son coefficient viral est sans commune mesure : un chiche 1-to-1 touche une personne, un chiche de groupe collé dans une conversation en touche quinze. Le modèle de données est identique.

### Étape 2 — Compte & dashboard

- Conversion de la session anonyme en compte réel (OTP 6 chiffres)
- Dashboard « Mes chiches »
- Supabase Realtime sur les résultats (utile quand l'onglet est ouvert, juste après le partage)

### Étape 3 — Le shell PWA

- Manifest, jeu d'icônes, `start_url` sur `/app`
- Service worker **scopé hors `/c/*`**
- Écran d'installation contextuel post-partage, avec les deux variantes iOS et Android

### Étape 4 — Notifications push

- Clés VAPID, table `push_subscriptions`, enregistrement de l'abonnement
- Edge Function Supabase déclenchée par un trigger sur `responses`
- **Batching dès le départ** : un chiche de groupe avec 15 réponses ne doit pas produire 15 notifications. Digest sur fenêtre glissante de quelques minutes (« 5 personnes ont relevé »)

### Étape 5 — Type « 1-to-1 »

Aucun changement de modèle de données : c'est une variante d'interface.

### Étape 6 — Polish

Animations, états vides (mascotte), soin de l'image OG, préparation des types V2 (sondage de créneaux, chiche ouvert/viral).

### Ce qui a changé par rapport au cadrage initial

| Élément | Avant | Maintenant | Raison |
|---|---|---|---|
| PWA / service worker | Étape 0 | Étape 3 | Le shell ne sert à rien tant que la boucle n'existe pas ; un SW mal scopé en début de projet est un piège |
| Type « groupe » | Étape 5 | Étape 1 | Coefficient viral bien supérieur, modèle de données identique |
| Partage natif | Étape 4 isolée | Intégré à l'étape 1 | Fait partie de la boucle, pas d'un lot séparé |
| Push | Absent | Étape 4 dédiée | Devient central dès lors que la PWA est installée |
| Auth | Email + mot de passe en étape 0 | OTP différé en étape 2 | Le signup en amont tue le funnel |
| Frontend | React + Vite | Next.js | Balises OG non négociables pour le partage WhatsApp |
| Backend Express | Question ouverte | Écarté | Supabase + Route Handlers suffisent |

---

## 11. Décisions restantes

1. **Disponibilité du nom** — à vérifier : domaine (`chiche.app`, `chiche.fr`), INPI classes 9 et 42, EUIPO si cible européenne, collision App Store / Play Store. « Chiche » étant un mot du dictionnaire, un dépôt **semi-figuratif** (nom + pois chiche stylisé) sera plus solide et moins coûteux à défendre qu'un dépôt verbal seul.
2. **Repli notification pour les non-installés** — l'initiateur qui refuse l'installation, ou qui est sur desktop, ne saura jamais qu'on lui a répondu. Mail de notification en secours, ou on assume ? *À trancher avant l'étape 4.*
3. **Limitation de débit sur `submit_response`** — mécanisme et seuils. *À trancher avant toute exposition publique large.*

---

## 12. Risques identifiés

| Risque | Gravité | Atténuation |
|---|---|---|
| Aperçu WhatsApp cassé ou générique | **Critique** — tue la conversion à la racine | SSR + OG dès l'étape 1, testé sur un vrai fil de discussion |
| Service worker qui met `/c/*` en cache | Élevée — répondants sur données périmées | Scope `/app` strict, vérifié à l'étape 3 |
| Perte de session à l'installation sur iOS | Élevée — pire premier contact possible | `owner_token` + compte réel avant installation |
| Spam sur `submit_response` | Moyenne | Rate limit (décision §11.3) |
| Doublons de vote | Faible — compteur, pas un scrutin | Prénom + `localStorage`, assumé |
| Nom indisponible ou déjà déposé | Moyenne — coût de renommage croissant avec le temps | Vérifier **avant l'étape 3** (manifest, icônes, domaine) |
