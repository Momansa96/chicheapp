-- Étape 2 — Realtime sur les résultats (chiche-plan.md §10)
--
-- Realtime n'est utilisé que côté initiateur authentifié : `postgres_changes`
-- applique les policies RLS du rôle qui s'abonne, et `anon` n'en a aucune (§7).
-- Un abonnement anonyme ne recevrait donc jamais rien — c'est précisément
-- pourquoi la page publique se contente d'un polling.
--
-- La policy « owner reads own responses » (migration 0002) est ce qui autorise
-- l'initiateur à recevoir les INSERT de ses propres chiches, et elle seule.
do $$
begin
  alter publication supabase_realtime add table responses;
exception
  when duplicate_object then null;  -- déjà dans la publication
end;
$$;
