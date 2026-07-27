-- Étape 0 — RLS en refus par défaut (chiche-plan.md §7)
--
-- INVARIANT : aucune policy pour le rôle `anon`, sur aucune table.
-- Une policy SELECT pour anon, même en `using (true)`, permettrait à n'importe
-- qui d'appeler l'API REST Supabase et de lire TOUS les chiches de TOUS les
-- utilisateurs. RLS ne sait pas exprimer « seulement si tu connais le slug ».
-- Tout accès public passe par les fonctions security definer (migration 0003).

alter table challenges        enable row level security;
alter table responses         enable row level security;
alter table push_subscriptions enable row level security;

-- L'initiateur authentifié voit et gère ses propres chiches
create policy "owner reads own challenges" on challenges
  for select to authenticated using (owner_id = auth.uid());

create policy "owner updates own challenges" on challenges
  for update to authenticated using (owner_id = auth.uid());

create policy "owner inserts own challenges" on challenges
  for insert to authenticated with check (owner_id = auth.uid());

-- L'initiateur lit les réponses de ses chiches.
-- Nécessaire aussi pour Realtime : sans policy SELECT, pas d'abonnement.
-- C'est pourquoi le compteur de la page publique se fait par polling et non
-- par Realtime — `anon` n'a aucune policy, donc aucun abonnement possible.
create policy "owner reads own responses" on responses
  for select to authenticated using (
    exists (
      select 1 from challenges c
      where c.id = responses.challenge_id and c.owner_id = auth.uid()
    )
  );

create policy "user manages own push subs" on push_subscriptions
  for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());
