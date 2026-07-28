-- §11.3 — Limitation de débit sur submit_response
--
-- Mécanisme : en base, dans la fonction elle-même.
--
-- Le §7 évoquait « rate limit Supabase ou middleware Next sur la route
-- publique ». Le middleware Next est un leurre : le répondant appelle
-- l'endpoint REST de Supabase directement depuis son navigateur, notre serveur
-- n'est pas sur le chemin. Router les réponses par une route à nous ajouterait
-- un saut sans fermer l'endpoint REST, qui resterait appelable en direct.
-- La base est le seul point de convergence de toutes les écritures.

-- Sel de pseudonymisation, tiré une fois à la création.
-- On ne stocke jamais d'IP en clair : le produit ne vend pas de la donnée (§1),
-- et une IP est une donnée personnelle. Le sel plus une rétention d'une heure
-- suffisent à l'usage — compter — sans conserver d'identifiant réel.
create table rate_limit_config (
  id   smallint primary key default 1 check (id = 1),
  salt text not null default gen_random_uuid()::text
);
insert into rate_limit_config (id) values (1);
alter table rate_limit_config enable row level security;

-- Journal des soumissions abouties. Une ligne par réponse enregistrée.
--
-- On ne journalise que les succès, et c'est structurel : la fonction s'exécute
-- dans une transaction unique, donc toute ligne écrite avant un `raise` serait
-- annulée avec lui. Ce que la limite plafonne, ce sont les écritures réelles
-- dans `responses` — c'est-à-dire exactement ce qui constitue le spam.
create table submit_journal (
  ip_hash      text,
  challenge_id uuid not null,
  created_at   timestamptz not null default now()
);

create index submit_journal_purge  on submit_journal (created_at);
create index submit_journal_ip     on submit_journal (ip_hash, created_at) where ip_hash is not null;
create index submit_journal_chiche on submit_journal (challenge_id, created_at);

-- Aucune policy sur ces deux tables : seule `submit_response`, en security
-- definer, y touche. Le sel ne doit jamais sortir.
alter table submit_journal enable row level security;

/**
 * IP du demandeur, telle que la voit PostgREST.
 *
 * `cf-connecting-ip` est posé par l'infrastructure de Supabase et n'est pas
 * falsifiable par le client. `x-forwarded-for` sert de repli, et on en prend le
 * DERNIER élément : un client peut préfixer cet en-tête de valeurs inventées,
 * le proxy de confiance ajoute la vraie en fin de liste.
 *
 * Renvoie null hors contexte HTTP (psql, tests) — les limites par IP sont alors
 * ignorées, celle par chiche continue de s'appliquer.
 */
create or replace function public.ip_demandeur()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_headers json;
  v_xff     text[];
begin
  v_headers := nullif(current_setting('request.headers', true), '')::json;
  if v_headers is null then
    return null;
  end if;

  if coalesce(trim(v_headers ->> 'cf-connecting-ip'), '') <> '' then
    return trim(v_headers ->> 'cf-connecting-ip');
  end if;

  v_xff := string_to_array(coalesce(v_headers ->> 'x-forwarded-for', ''), ',');
  if array_length(v_xff, 1) is null then
    return null;
  end if;

  return nullif(trim(v_xff[array_length(v_xff, 1)]), '');
end;
$$;

/**
 * submit_response, avec limitation de débit.
 *
 * Trois plafonds glissants sur une heure, du plus fin au plus large :
 *
 *   1. (IP, chiche) — 8/h. Vise le cas concret : quelqu'un qui gonfle un
 *      compteur depuis son téléphone. Tolère un foyer ou un bureau partagé,
 *      où plusieurs personnes répondent légitimement depuis une même IP.
 *   2. IP, tous chiches — 40/h. Vise le balayage ou le spam automatisé.
 *   3. Chiche, toutes IP — 300/h. Vise l'inondation distribuée d'un chiche.
 *
 * Ces seuils sont volontairement larges. La tension est réelle : le NAT des
 * opérateurs mobiles peut placer de nombreux utilisateurs derrière une même
 * IP, et un chiche de groupe qui circule dans une conversation WhatsApp est
 * exactement le trafic légitime qu'on ne veut pas bloquer. Un faux positif
 * coûte plus cher qu'un faux négatif : le coût de participation du répondant
 * doit rester proche de zéro (§3). À revoir avec du trafic réel.
 */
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
  v_ip           text;
  v_ip_hash      text;
  v_sel          text;
begin
  select id into v_challenge_id
  from challenges
  where slug = p_slug
    and status = 'open'
    and (expires_at is null or expires_at > now());

  if v_challenge_id is null then
    raise exception 'challenge_not_found';
  end if;

  if length(trim(p_display_name)) not between 1 and 40 then
    raise exception 'invalid_name';
  end if;

  select salt into v_sel from rate_limit_config where id = 1;
  v_ip := ip_demandeur();
  if v_ip is not null then
    v_ip_hash := md5(v_ip || v_sel);
  end if;

  if v_ip_hash is not null then
    if (
      select count(*) from submit_journal
       where ip_hash = v_ip_hash
         and challenge_id = v_challenge_id
         and created_at > now() - interval '1 hour'
    ) >= 8 then
      raise exception 'rate_limited';
    end if;

    if (
      select count(*) from submit_journal
       where ip_hash = v_ip_hash
         and created_at > now() - interval '1 hour'
    ) >= 40 then
      raise exception 'rate_limited';
    end if;
  end if;

  if (
    select count(*) from submit_journal
     where challenge_id = v_challenge_id
       and created_at > now() - interval '1 hour'
  ) >= 300 then
    raise exception 'rate_limited';
  end if;

  insert into responses (challenge_id, display_name, answer)
  values (v_challenge_id, trim(p_display_name), p_answer);

  insert into submit_journal (ip_hash, challenge_id)
  values (v_ip_hash, v_challenge_id);

  -- Purge opportuniste : la rétention est d'une heure, et passer un balai
  -- toutes les cent soumissions coûte moins qu'une tâche planifiée de plus.
  if random() < 0.01 then
    delete from submit_journal where created_at < now() - interval '1 hour';
  end if;
end;
$$;

revoke all on function public.ip_demandeur() from public;
revoke all on function public.submit_response(text, text, text) from public;
grant execute on function public.submit_response(text, text, text) to anon, authenticated;
