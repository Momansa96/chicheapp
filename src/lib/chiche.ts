import { nanoid } from "nanoid";

import type { SupabaseClient } from "@supabase/supabase-js";

/** Types de chiche. Le modèle de données est identique pour les deux (§10). */
export type ChicheType = "group" | "one_to_one";

export type ChicheStatus = "open" | "closed";

/** Réponse telle que la renvoie `get_challenge_by_slug` — jamais plus. */
export type ChicheResponse = {
  name: string;
  answer: string;
};

/** Vue publique d'un chiche. Ni `owner_id`, ni `owner_token`, ni `slug`. */
export type PublicChiche = {
  title: string;
  type: ChicheType;
  config: Record<string, unknown>;
  status: ChicheStatus;
  created_at: string;
  responses: ChicheResponse[];
};

/**
 * Le slug est une frontière de sécurité, pas un identifiant cosmétique (§5) :
 * il est la seule chose qui protège l'accès à un chiche. 10 caractères
 * nanoid ≈ 64 bits d'entropie — ne pas raccourcir.
 */
export function newSlug(): string {
  return nanoid(10);
}

/** Jeton de récupération hors session, pour la frontière Safari ↔ PWA iOS (§6). */
export function newOwnerToken(): string {
  return nanoid(32);
}

/**
 * Garantit une session (anonyme si besoin) pour l'initiateur.
 *
 * `signInAnonymously()` crée une vraie ligne dans `auth.users`, donc
 * `challenges.owner_id` est renseigné dès le premier chiche. La conversion en
 * compte réel par OTP conserve le même UUID : aucune migration de données.
 */
export async function ensureSession(supabase: SupabaseClient) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) return session.user;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.user;
}

/** Lecture publique par slug — le seul chemin de lecture pour `anon`. */
export async function getChicheBySlug(
  supabase: SupabaseClient,
  slug: string,
): Promise<PublicChiche | null> {
  const { data, error } = await supabase.rpc("get_challenge_by_slug", {
    p_slug: slug,
  });
  if (error) throw error;
  return (data as PublicChiche | null) ?? null;
}

/** Écriture publique — le seul chemin d'insertion dans `responses` pour `anon`. */
export async function submitResponse(
  supabase: SupabaseClient,
  slug: string,
  displayName: string,
  answer: string,
): Promise<void> {
  const { error } = await supabase.rpc("submit_response", {
    p_slug: slug,
    p_display_name: displayName,
    p_answer: answer,
  });
  if (error) throw error;
}
