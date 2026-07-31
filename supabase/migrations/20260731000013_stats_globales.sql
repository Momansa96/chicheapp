-- Tableau de bord de fondateur (plan-stats.md).
--
-- Tout ce que cette migration expose est calculé à partir de colonnes qui
-- existent déjà : `challenges` (created_at, status, expires_at, seen_at) et
-- `responses` (created_at, answer). Aucun événement n'est loggé, aucune table
-- d'analytics n'est créée — huit des dix chiffres visés étaient déjà en base,
-- et construire un pipeline d'événements avant de les regarder aurait été bâtir
-- l'usine avant de savoir ce qu'on veut produire.
--
-- Ce qui n'y est PAS, volontairement : les ouvertures de `/c/[slug]`, donc le
-- « taux de réponse ÷ ouvertures ». D'une part la page publique ne peut rien
-- écrire (aucune policy `anon`, §6 des invariants), d'autre part les crawlers
-- WhatsApp/Facebook et les deux `fetch()` de préchauffage de `Resultats.tsx`
-- ouvriraient le compteur eux-mêmes. Un dénominateur qui compte des robots
-- fabrique un problème de conversion imaginaire — mieux vaut l'absence assumée.
--
-- Et ce qui ne peut pas y être : les chiches supprimés. La migration 0011 fait
-- un `delete` physique, avec cascade sur `responses` ; la ligne n'existe plus.
-- Ne pas ajouter de colonne « supprimés » : elle vaudrait zéro pour toujours,
-- ce qui se lit comme « personne ne supprime ».

-- Qui a le droit de voir les chiffres globaux.
--
-- Une table et non un UUID en dur dans le corps de la fonction : ajouter
-- quelqu'un ne doit pas demander une migration, et un UUID de compte n'a rien
-- à faire dans le schéma.
create table admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table admins enable row level security;

-- Une seule policy, et volontairement en lecture seule sur sa propre ligne :
-- le tableau de bord affiche un lien vers `/app/stats` seulement aux admins, et
-- il lui faut donc pouvoir poser la question. Cette policy ne révèle rien de
-- plus que la réponse à « suis-je admin ? », que l'intéressé apprendrait de
-- toute façon en ouvrant l'écran. Aucune énumération n'est possible : sans
-- `user_id = auth.uid()`, la ligne est invisible.
--
-- Aucune policy d'écriture, donc aucune : on s'ajoute par le SQL editor, avec
-- le rôle de service. Se promouvoir admin depuis le client n'a pas de sens.
create policy "chacun voit sa propre ligne admin" on admins
  for select to authenticated using (user_id = auth.uid());

-- Tous les chiffres en un seul aller-retour.
--
-- Une fonction qui renvoie un `jsonb`, et non dix vues : dix objets, ce sont
-- dix grants à révoquer et dix occasions d'en oublier un. Ici il n'y a qu'une
-- porte, et son garde est dans son corps.
create or replace function stats_globales()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  resultat jsonb;
begin
  -- `security definer` contourne RLS par construction : sans ce garde, la
  -- fonction rendrait les chiffres de tout le monde à n'importe quelle session.
  -- `auth.uid() is null` est testé d'abord — un appelant sans session ne doit
  -- pas atteindre le `select` sur `admins`.
  if auth.uid() is null or not exists (
    select 1 from admins where user_id = auth.uid()
  ) then
    raise exception 'acces_refuse';
  end if;

  with
  -- Une ligne par chiche, avec ce que ses réponses en disent. Toutes les
  -- agrégations ci-dessous en partent : la jointure ne se fait qu'une fois.
  par_chiche as (
    select
      c.id,
      c.owner_id,
      c.type,
      c.status,
      c.created_at,
      c.expires_at,
      c.seen_at,
      count(r.id)                                    as reponses,
      -- Miroir de `ANSWER_YES` (src/lib/chiche.ts). SQL ne peut pas importer
      -- la constante ; si elle change, ce littéral change avec elle.
      count(r.id) filter (where r.answer = 'chiche') as releves,
      min(r.created_at)                              as premiere
    from challenges c
    left join responses r on r.challenge_id = c.id
    group by c.id
  ),
  -- Délai entre la création d'un chiche et sa n-ième réponse, en secondes.
  -- C'est la promesse du produit — « décider vite » — rendue mesurable.
  delais as (
    select
      rangs.rang,
      extract(epoch from (rangs.created_at - c.created_at)) as secondes
    from (
      select
        challenge_id,
        created_at,
        row_number() over (partition by challenge_id order by created_at) as rang
      from responses
    ) rangs
    join challenges c on c.id = rangs.challenge_id
    where rangs.rang in (1, 3, 5)
  )
  select jsonb_build_object(

    'genere_le', now(),

    -- Les trois chiffres qui disent si le produit vit. Par semaine, parce que
    -- le quotidien est trop bruité à ce volume, et sur douze semaines parce
    -- qu'au-delà la tendance ne se lit plus sur un écran de téléphone.
    'semaines', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.semaine desc)
      from (
        select
          date_trunc('week', pc.created_at at time zone 'Europe/Paris')::date as semaine,
          count(*)                                as chiches,
          -- Le chiffre qui compte vraiment : dix chiches lancés par une seule
          -- personne ne disent pas la même chose que dix par dix personnes.
          count(distinct pc.owner_id)             as initiateurs,
          count(*) filter (where pc.reponses > 0) as avec_reponse,
          -- Médiane et non moyenne : une réponse arrivée trois jours plus tard
          -- déplace une moyenne, pas une médiane. Les chiches sans réponse
          -- donnent un `null` que l'agrégat ignore — d'où l'importance
          -- d'afficher `avec_reponse` juste à côté (biais du survivant).
          percentile_cont(0.5) within group (
            order by extract(epoch from (pc.premiere - pc.created_at))
          )                                       as median_premiere
        from par_chiche pc
        where pc.created_at > now() - interval '12 weeks'
        group by 1
      ) s
    ), '[]'::jsonb),

    'reponses_par_jour', coalesce((
      select jsonb_agg(to_jsonb(j) order by j.jour)
      from (
        select
          (created_at at time zone 'Europe/Paris')::date as jour,
          count(*)                                       as reponses
        from responses
        where created_at > now() - interval '14 days'
        group by 1
      ) j
    ), '[]'::jsonb),

    'volume', (
      select jsonb_build_object(
        'chiches',            count(*),
        'reponses',           coalesce(sum(reponses), 0),
        'moyenne_par_chiche', round(coalesce(avg(reponses), 0)::numeric, 2),
        'mediane_par_chiche', percentile_cont(0.5) within group (order by reponses),
        'sans_reponse',       count(*) filter (where reponses = 0)
      )
      from par_chiche
    ),

    -- Bruts, pas en pourcentage : la division se fait à l'affichage, où le cas
    -- « aucune réponse du tout » se traite sans inventer un taux.
    'acceptation', (
      select jsonb_build_object(
        'releves', count(*) filter (where answer = 'chiche'),
        'autres',  count(*) filter (where answer <> 'chiche'),
        'total',   count(*)
      )
      from responses
    ),

    'delais', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.rang)
      from (
        select
          rang,
          percentile_cont(0.5) within group (order by secondes) as secondes,
          count(*)                                              as chiches
        from delais
        group by rang
      ) d
    ), '[]'::jsonb),

    'types', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.chiches desc)
      from (
        select
          type,
          count(*)                                    as chiches,
          round(coalesce(avg(reponses), 0)::numeric, 2) as moyenne_reponses,
          count(*) filter (where reponses > 0)        as avec_reponse
        from par_chiche
        group by type
      ) t
    ), '[]'::jsonb),

    -- Un chiche clos à la main l'emporte sur un chiche expiré : c'est un geste
    -- explicite de l'initiateur, l'expiration n'est que l'écoulement du temps.
    'fin_de_vie', (
      select jsonb_build_object(
        'ouverts', count(*) filter (
          where status = 'open' and (expires_at is null or expires_at > now())
        ),
        'clos', count(*) filter (where status = 'closed'),
        'expires_avec_reponses', count(*) filter (
          where status = 'open' and expires_at <= now() and reponses > 0
        ),
        'expires_sans_reponse', count(*) filter (
          where status = 'open' and expires_at <= now() and reponses = 0
        )
      )
      from par_chiche
    ),

    -- `Europe/Paris` et non UTC : calculée en UTC, l'hypothèse « vendredi
    -- 17-20 h » est décalée de deux heures l'été et d'une l'hiver, ce qui suffit
    -- à la rendre invérifiable. `isodow` : 1 = lundi, 7 = dimanche.
    'creation_par_jour', coalesce((
      select jsonb_agg(to_jsonb(j) order by j.jour)
      from (
        select
          extract(isodow from created_at at time zone 'Europe/Paris')::int as jour,
          count(*)                                                        as chiches
        from challenges
        group by 1
      ) j
    ), '[]'::jsonb),

    'creation_par_heure', coalesce((
      select jsonb_agg(to_jsonb(h) order by h.heure)
      from (
        select
          extract(hour from created_at at time zone 'Europe/Paris')::int as heure,
          count(*)                                                       as chiches
        from challenges
        group by 1
      ) h
    ), '[]'::jsonb),

    -- La boucle de notification, mesurée là où elle se referme vraiment :
    -- `seen_at` dit que quelqu'un a lu ses réponses, ce que `notified_at` ne
    -- dit pas (il dit seulement que le digest est parti). Restreint aux chiches
    -- ayant reçu une réponse : un chiche sans réponse n'avait rien à ouvrir, et
    -- l'inclure ferait baisser le taux sans qu'il se soit rien passé.
    'boucle', (
      select jsonb_build_object(
        'avec_reponse', count(*),
        'ouverts',      count(*) filter (where seen_at is not null)
      )
      from par_chiche
      where reponses > 0
    )

  ) into resultat;

  return resultat;
end;
$$;

-- La règle de la migration 0010 : `revoke ... from public` ne ferme rien, parce
-- que Supabase accorde `execute` à `anon` et `authenticated` nominativement.
-- La révocation doit donc nommer `anon`.
--
-- `authenticated` garde le droit d'appel : le garde du corps de la fonction
-- fait le tri, et c'est le seul endroit où il peut le faire — la session de
-- l'appelant n'existe pas au niveau des grants.
revoke all on function public.stats_globales() from public, anon;
grant execute on function public.stats_globales() to authenticated;
