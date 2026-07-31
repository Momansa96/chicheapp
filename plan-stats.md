# Tableau de bord de fondateur — plan

Écran `/app/stats`, réservé au fondateur, alimenté par ce qui est **déjà en base**.

## Pourquoi pas d'événements

La discussion initiale proposait de logger `challenge_created`, `challenge_shared`,
`challenge_opened`, etc. avant de calculer quoi que ce soit. C'est l'ordre inverse
du bon : `challenges` (`created_at`, `status`, `expires_at`, `seen_at`) et
`responses` (`created_at`, `answer`) contiennent déjà de quoi calculer huit des
dix chiffres visés, en SQL pur, sans instrumenter une seule ligne de client.

Un seul événement manquerait vraiment — l'ouverture de `/c/[slug]`, dénominateur
du « taux de réponse ». Il est volontairement **hors périmètre** ici, pour deux
raisons qui ne se voient qu'en lisant l'architecture :

1. `/c/[slug]` ne peut rien écrire — aucune policy `anon` (invariant 6). Il
   faudrait une 5ᵉ fonction `security definer`, donc une surface publique de plus
   à limiter en débit.
2. Les crawlers WhatsApp/Facebook ouvrent la page, et les deux `fetch()` de
   préchauffage de `Resultats.tsx` appellent l'image OG **exprès**. Un compteur
   naïf mesurerait des robots et le préchauffage de l'initiateur : le taux de
   réponse afficherait un problème de conversion imaginaire.

Mieux vaut l'absence assumée qu'un chiffre faux.

## Métrique impossible, à ne pas réintroduire

**Les chiches supprimés ne sont pas comptables.** La migration 0011 fait un
`delete` physique, avec `on delete cascade` sur `responses`. La ligne n'existe
plus. Toute colonne « supprimés » afficherait zéro pour toujours — ce qui se lit
comme « personne ne supprime », c'est-à-dire l'inverse de la vérité.

## Accès

Fondateur uniquement. Les chiffres sont globaux, tous utilisateurs confondus :
ce n'est pas une fonctionnalité produit.

- table `admins`, RLS activée, une seule policy `select` en
  `user_id = auth.uid()` — chacun peut savoir s'il est admin, personne ne peut
  énumérer les autres ;
- `stats_globales()`, `security definer`, `set search_path = public`, **avec le
  garde dans le corps** (`raise exception` si l'appelant n'est pas dans
  `admins`) ;
- `grant execute to authenticated`, et **`revoke all from anon` nominativement** —
  la règle de la migration 0010 : `revoke ... from public` ne ferme rien.

Une seule fonction qui renvoie un `jsonb`, pas dix vues : un aller-retour, et une
seule porte à surveiller.

Un non-admin qui atteint `/app/stats` reçoit un `notFound()`, pas un « accès
refusé » — l'écran ne s'annonce pas.

## Contenu

**En haut, les trois chiffres qui disent si le produit vit** (par semaine, 12
semaines) : chiches créés et **initiateurs distincts**, % de chiches avec ≥ 1
réponse, délai médian jusqu'à la première réponse.

**En dessous :**

- réponses par jour (14 jours), moyenne et médiane par chiche ;
- taux d'acceptation (`answer = 'chiche'`) ;
- délais médians jusqu'aux 1ʳᵉ, 3ᵉ et 5ᵉ réponses — la promesse « décider vite » ;
- répartition `group` / `one_to_one` ;
- fin de vie : ouverts / clos à la main / expirés avec réponses / expirés à zéro ;
- création par jour de semaine et par heure, **en `Europe/Paris`** — calculé en
  UTC, l'hypothèse « vendredi 17-20 h » est décalée de deux heures l'été ;
- % de chiches **ayant reçu une réponse** dont l'initiateur a lu les résultats
  (`seen_at`) — la boucle de notification, mais **en plancher et non en
  mesure** : `seen_at` n'est écrit que par `MarquerVu`, qui ne vit que sur
  `/app/c/[slug]`. Une création lancée depuis la landing atterrit sur
  `/r/[slug]?t=…`, hors session et sans service worker, où rien ne peut être
  écrit — ces lectures-là ne seront jamais comptées. D'où le libellé « lus dans
  l'app » et la note sous le chiffre : sans elles, une boucle en bonne santé
  passerait pour cassée. Le combler demanderait une porte `security definer`
  par `owner_token` ; à rouvrir quand il y aura un vrai usage à mesurer.

Agrégats seuls : ni `title`, ni `slug`, ni `display_name`, ni `owner_id` ne
sortent de la fonction. Cohérent avec le reste du produit, qui ne stocke déjà les
IP qu'en `md5(ip + sel)` avec une rétention d'une heure.

### Deux pièges de calcul

- **Médianes, jamais moyennes**, sur les délais : une réponse arrivée trois jours
  plus tard déplace une moyenne, pas une médiane.
- **Biais du survivant** : « 80 % répondent en moins de 3 min » ne porte que sur
  les chiches ayant reçu une réponse. Le % de chiches à zéro réponse est donc
  affiché **à côté**, jamais ailleurs.

## Fichiers

| Fichier | Rôle |
|---|---|
| `supabase/migrations/20260731000013_stats_globales.sql` | table `admins`, fonction, grants |
| `src/lib/stats.ts` | types, `lireStats()`, `estAdmin()` |
| `src/app/app/stats/page.tsx` | écran serveur, `notFound()` si non admin |
| `src/components/TableauStats.tsx` | rendu |
| `src/lib/format.ts` | `duree()` — retouche |
| `src/app/app/page.tsx` | lien discret, admin seulement — retouche |
| `scripts/verify-etape-0.mjs` | deux contrôles de plus — retouche |

## Mise en service

Une ligne à insérer à la main, depuis le SQL editor de Supabase :

```sql
insert into admins (user_id) values ('<ton auth.uid()>');
```

Pas dans la migration : un UUID de compte n'a rien à faire dans le schéma.

## Vérification

`npm run verify:etape-0` passe de 15 à 18 contrôles :

- `stats_globales()` appelée en `anon` → refus sur les droits ;
- appelée par une session **authentifiée non admin** → refus par le garde ;
- `select * from admins` en anonyme → zéro ligne, comme pour `challenges` et
  `responses` : une table nouvelle est exactement ce que ce filet surveille.

C'est le filet habituel : une fonction `security definer` de plus, une
vérification de plus.
