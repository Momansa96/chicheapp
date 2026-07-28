-- Étape 4 — Digest de notifications (chiche-plan.md §10)
--
-- Le batching est exigé « dès le départ » : un chiche de groupe avec 15
-- réponses ne doit pas produire 15 notifications, mais une seule disant
-- « 5 personnes ont relevé ».
--
-- Écart assumé au plan : celui-ci décrit « une Edge Function déclenchée par un
-- trigger sur responses ». Un trigger par ligne est justement ce qui produit
-- 15 notifications — il ne peut pas batcher. On draine donc une file par tâche
-- planifiée (toutes les minutes), et `notified_at` tient lieu de file.

alter table responses add column notified_at timestamptz;

-- Index partiel : la tâche ne cherche jamais que les réponses non notifiées,
-- qui sont une fraction minuscule de la table passé quelques minutes.
create index responses_a_notifier on responses (challenge_id)
  where notified_at is null;

/**
 * Réclame les digests prêts à partir, et les marque notifiés dans la même
 * instruction.
 *
 * La réclamation est atomique (UPDATE ... RETURNING dans une CTE) : deux
 * exécutions concurrentes de la tâche ne peuvent pas notifier deux fois les
 * mêmes réponses. On choisit ainsi « au plus une fois » plutôt que « au moins
 * une fois » — pour une notification, spammer est pire que rater.
 *
 * Fenêtre glissante : on attend `p_quiet` de silence sur un chiche avant
 * d'envoyer, pour agréger une rafale de réponses. `p_max_attente` borne le cas
 * où les réponses arrivent en continu et où le silence ne vient jamais.
 */
create or replace function public.reclamer_digests(
  p_quiet        interval default '3 minutes',
  p_max_attente  interval default '15 minutes'
)
returns table (
  owner_id   uuid,
  slug       text,
  title      text,
  nb_releves int,
  nb_total   int,
  noms       text[]
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidats as (
    select r.challenge_id
      from responses r
     where r.notified_at is null
     group by r.challenge_id
    having max(r.created_at) < now() - p_quiet
        or min(r.created_at) < now() - p_max_attente
  ),
  reclamees as (
    update responses r
       set notified_at = now()
      from candidats c
     where r.challenge_id = c.challenge_id
       and r.notified_at is null
    returning r.challenge_id, r.display_name, r.answer
  )
  select c.owner_id,
         c.slug,
         c.title,
         -- 'chiche' est la valeur de ANSWER_YES côté applicatif
         -- (src/lib/chiche.ts). Les deux doivent rester alignés.
         count(*) filter (where x.answer = 'chiche')::int,
         count(*)::int,
         coalesce(
           array_agg(x.display_name order by x.display_name)
             filter (where x.answer = 'chiche'),
           '{}'::text[]
         )
    from reclamees x
    join challenges c on c.id = x.challenge_id
   group by c.owner_id, c.slug, c.title;
end;
$$;

-- Réservée à la tâche planifiée. Ni `anon` ni `authenticated` n'y touchent :
-- elle marque des lignes comme notifiées, l'exposer permettrait d'étouffer
-- les notifications d'autrui.
revoke all on function public.reclamer_digests(interval, interval) from public;
grant execute on function public.reclamer_digests(interval, interval) to service_role;
