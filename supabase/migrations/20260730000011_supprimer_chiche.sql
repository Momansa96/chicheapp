-- Suppression d'un chiche par son initiateur.
--
-- La migration 0002 déclarait `select`, `insert` et `update` sur `challenges`,
-- pas `delete` : le ménage était donc impossible, y compris via l'API. Passé
-- une vingtaine de chiches, le tableau de bord n'est plus consultable.
--
-- RLS est en refus par défaut, donc la seule condition à écrire est la
-- propriété. Les réponses partent par le `on delete cascade` de la migration
-- 0001 ; `submit_journal` ne porte volontairement pas de clé étrangère (§11.3)
-- mais sa rétention d'une heure fait le ménage toute seule.
--
-- Ne PAS confondre avec `status = 'closed'`, qui existe déjà et répond à un
-- autre besoin : clore laisse le lien vivant — `get_challenge_by_slug` ne
-- filtre pas sur le statut, seul `submit_response` refuse d'écrire — et le
-- répondant qui rouvre la conversation voit « Ce chiche est clos ». Supprimer
-- rend le lien mort. C'est pourquoi l'interface propose les deux gestes.
create policy "owner deletes own challenges" on challenges
  for delete to authenticated using (owner_id = auth.uid());
