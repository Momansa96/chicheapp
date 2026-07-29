-- Un abonnement push ne pouvait pas changer de propriétaire, et c'est ce qui
-- rendait les notifications silencieuses.
--
-- `endpoint` est unique, et la policy « user manages own push subs » est en
-- `using (user_id = auth.uid())`. Quand l'identité anonyme change — PWA
-- réinstallée, stockage évincé, frontière Safari <-> écran d'accueil (§9) — le
-- nouvel utilisateur retombe sur la ligne de l'ancien, qui lui est invisible.
-- L'`upsert` échoue alors en 42501 (vérifié contre la vraie base), et
-- l'utilisateur n'a plus aucun moyen de se réabonner : le navigateur, lui,
-- a toujours sa permission accordée.
--
-- Un `endpoint` identifie un couple (appareil, installation), pas une
-- personne. Celui qui tient la session sur cet appareil en est le propriétaire
-- légitime : on reprend la ligne au lieu de buter dessus.
--
-- Surface d'attaque : connaître un `endpoint` permet de se l'attribuer, donc
-- de détourner les notifications de l'appareil correspondant. Ce sont des URL
-- capabilities longues et non devinables, que seul le navigateur détient, et
-- jamais exposées par nos fonctions publiques. Le gain — un produit qui cesse
-- de mentir sur l'état de ses notifications — vaut ce risque.

create or replace function public.enregistrer_abonnement_push(
  p_endpoint text,
  p_p256dh   text,
  p_auth     text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'session requise';
  end if;

  if coalesce(p_endpoint, '') = '' then
    raise exception 'endpoint requis';
  end if;

  delete from push_subscriptions where endpoint = p_endpoint;

  insert into push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end;
$$;

-- `anon` n'y touche pas : seul un porteur de session s'abonne. Les sessions
-- anonymes de `signInAnonymously()` portent bien le rôle `authenticated`.
revoke all on function public.enregistrer_abonnement_push(text, text, text) from public;
grant execute on function public.enregistrer_abonnement_push(text, text, text) to authenticated;
