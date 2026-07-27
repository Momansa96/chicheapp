-- Étape 0 — Les deux seules portes d'entrée publiques (chiche-plan.md §7)
--
-- `set search_path = public` est obligatoire sur toute fonction security
-- definer : sans ça, un objet malveillant placé dans un schéma prioritaire
-- peut détourner l'exécution avec les droits du propriétaire de la fonction.

-- Lecture publique par slug. Le slug (nanoid(10), ~64 bits) est la frontière
-- de sécurité. La fonction contrôle exactement les colonnes exposées :
-- owner_id, owner_token et slug ne sortent jamais.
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

-- Écriture publique. Le répondant n'a jamais de compte : c'est le seul
-- chemin d'insertion dans `responses` pour le rôle anon.
-- À surveiller (§7) : exposée publiquement, prévoir une limitation de débit
-- avant toute exposition large.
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

revoke all on function public.get_challenge_by_slug(text)          from public;
revoke all on function public.submit_response(text, text, text)    from public;
grant execute on function public.get_challenge_by_slug(text)       to anon, authenticated;
grant execute on function public.submit_response(text, text, text) to anon, authenticated;
