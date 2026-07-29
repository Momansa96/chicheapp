-- Le digest connaissait le prénom de ceux qui déclinent, et le jetait.
--
-- `noms` n'agrégeait que les `answer = 'chiche'`, si bien qu'un lot ne
-- contenant que des refus repartait avec un tableau vide et produisait
-- « Quelqu'un a répondu — une autre fois ». Sur un chiche 1-to-1 adressé
-- nommément, c'était absurde : la réponse ne pouvait venir que de la personne
-- visée, dont le prénom est dans `display_name`.
--
-- On ajoute `noms_autres`, sans toucher à `noms` : le message d'acceptation
-- (« Marie et Paul relèvent ton chiche ! ») doit continuer à ne citer que ceux
-- qui ont relevé.
--
-- `drop` puis `create` et non `create or replace` : le type de retour change,
-- et Postgres refuse de remplacer une fonction dont la table de sortie diffère.

drop function if exists public.reclamer_digests(interval, interval);

create function public.reclamer_digests(
  p_quiet        interval default '3 minutes',
  p_max_attente  interval default '15 minutes'
)
returns table (
  owner_id     uuid,
  slug         text,
  title        text,
  nb_releves   int,
  nb_total     int,
  noms         text[],
  noms_autres  text[]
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
         ),
         coalesce(
           array_agg(x.display_name order by x.display_name)
             filter (where x.answer <> 'chiche'),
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
