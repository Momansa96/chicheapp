-- Étape 1 — Écran de résultats hors session (chiche-plan.md §6, §8 étape 5)
--
-- L'initiateur doit voir ses résultats *immédiatement*, avant tout compte et
-- même après avoir perdu sa session anonyme (frontière de stockage
-- Safari <-> PWA installée sur iOS). Les policies RLS ne peuvent pas servir
-- ici : elles exigent `auth.uid()`, précisément ce qui manque dans ce cas.
--
-- Même principe que les deux fonctions du §7 : le secret voyage dans l'URL,
-- la fonction contrôle les colonnes exposées. owner_token fait 32 caractères
-- nanoid — ne pas raccourcir, c'est la seule protection de cet écran.
create or replace function public.get_results_by_token(
  p_slug  text,
  p_token text
)
returns json
language sql
security definer
set search_path = public
stable
as $$
  select json_build_object(
    'title',      c.title,
    'slug',       c.slug,
    'type',       c.type,
    'config',     c.config,
    'status',     c.status,
    'created_at', c.created_at,
    'responses',  coalesce((
      select json_agg(
        json_build_object(
          'name',       r.display_name,
          'answer',     r.answer,
          'created_at', r.created_at
        )
        order by r.created_at desc
      )
      from responses r where r.challenge_id = c.id
    ), '[]'::json)
  )
  from challenges c
  where c.slug = p_slug
    and c.owner_token = p_token;
$$;

revoke all on function public.get_results_by_token(text, text) from public;
grant execute on function public.get_results_by_token(text, text) to anon, authenticated;
