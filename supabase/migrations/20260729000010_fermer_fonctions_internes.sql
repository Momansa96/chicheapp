-- `revoke ... from public` ne ferme rien, et une porte réservée au cron était
-- ouverte à tout le monde depuis l'étape 4.
--
-- Supabase accorde `execute` sur les fonctions du schéma `public` à `anon` et
-- `authenticated` de façon NOMINATIVE, par privilèges par défaut. Révoquer
-- `public` ne retire pas un grant nominatif : les fonctions restaient donc
-- appelables avec la clé anon — qui est publique par construction, elle est
-- dans le bundle client.
--
-- Vérifié contre la vraie base : un client `anon` obtenait une réponse de
-- `reclamer_digests()`. N'importe qui pouvait donc réclamer les digests de
-- tous les utilisateurs — ce qui marque les réponses notifiées sans rien
-- envoyer, et étouffe leurs notifications définitivement — tout en récupérant
-- `owner_id`, `slug`, `title` et les prénoms des répondants. C'est exactement
-- ce que la migration 0006 annonçait vouloir empêcher.
--
-- Règle à retenir pour toute fonction non publique : révoquer nominativement
-- sur `anon, authenticated`, jamais seulement sur `public`. Les trois portes
-- destinées au répondant (`get_challenge_by_slug`, `submit_response`,
-- `get_results_by_token`) visent `anon` volontairement et ne sont pas touchées.

revoke all on function public.reclamer_digests(interval, interval)
  from anon, authenticated;

-- Appelée uniquement depuis `submit_response`, qui est `security definer` :
-- l'appel imbriqué s'exécute avec les droits du propriétaire, pas ceux de
-- l'appelant. La révocation ne casse donc pas la limitation de débit.
revoke all on function public.ip_demandeur()
  from anon, authenticated;

-- Le garde `auth.uid() is null` dans son corps la protégeait déjà, mais un
-- appelant sans session n'avait pas à l'atteindre.
revoke all on function public.enregistrer_abonnement_push(text, text, text)
  from anon;
